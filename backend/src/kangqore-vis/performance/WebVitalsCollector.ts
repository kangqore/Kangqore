import { prisma } from '../../lib/prisma';
import type { CwvSamplePayload } from '../core/types';
import { isPublicWebsitePath } from '../core/sitePaths';

const METRICS: ReadonlySet<string> = new Set(['LCP', 'INP', 'CLS', 'FCP', 'TTFB']);
const RATINGS: ReadonlySet<string> = new Set(['good', 'needs-improvement', 'poor']);

// The endpoint is public and unauthenticated, so every field is bounded.
const MAX_URL = 2048;
const MAX_NAVIGATION_TYPE = 32;
const MAX_USER_AGENT = 1024;

export type CwvRejection =
  | 'not-an-object'
  | 'url'
  | 'non-website-path'
  | 'metric'
  | 'value'
  | 'rating'
  | 'navigationType'
  | 'userAgent';

export type CwvValidation =
  | { ok: true; sample: CwvSamplePayload }
  | { ok: false; reason: CwvRejection };

const optionalString = (v: unknown, max: number): boolean =>
  v === undefined || v === null || (typeof v === 'string' && v.length <= max);

export class WebVitalsCollector {
  /**
   * Checks a beacon from the browser. Only website pages are measured: OS,
   * admin and auth pages are rejected here as well as in the browser, so a
   * stale or hand-crafted client cannot file them as website data.
   */
  static validate(payload: unknown): CwvValidation {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { ok: false, reason: 'not-an-object' };
    }
    const p = payload as Record<string, unknown>;
    if (typeof p.url !== 'string' || !p.url.startsWith('/') || p.url.length > MAX_URL) {
      return { ok: false, reason: 'url' };
    }
    if (!isPublicWebsitePath(p.url)) return { ok: false, reason: 'non-website-path' };
    if (typeof p.metric !== 'string' || !METRICS.has(p.metric)) return { ok: false, reason: 'metric' };
    if (typeof p.value !== 'number' || !Number.isFinite(p.value) || p.value < 0) {
      return { ok: false, reason: 'value' };
    }
    if (typeof p.rating !== 'string' || !RATINGS.has(p.rating)) return { ok: false, reason: 'rating' };
    if (!optionalString(p.navigationType, MAX_NAVIGATION_TYPE)) return { ok: false, reason: 'navigationType' };
    if (!optionalString(p.userAgent, MAX_USER_AGENT)) return { ok: false, reason: 'userAgent' };

    return {
      ok: true,
      sample: {
        url: p.url,
        metric: p.metric as CwvSamplePayload['metric'],
        value: p.value,
        rating: p.rating as CwvSamplePayload['rating'],
        navigationType: (p.navigationType as string | null | undefined) ?? undefined,
        userAgent: (p.userAgent as string | null | undefined) ?? undefined,
      },
    };
  }

  /** Stores a valid sample; returns false (and stores nothing) otherwise. */
  static async record(payload: unknown): Promise<boolean> {
    const checked = WebVitalsCollector.validate(payload);
    if (!checked.ok) return false;
    const { sample } = checked;
    const blueprint = await prisma.kangqoreVisPageBlueprint.findUnique({
      where: { url: sample.url },
      select: { id: true },
    });
    return prisma.kangqoreVisCwvSample
      .create({
        data: {
          blueprintId: blueprint?.id,
          url: sample.url,
          metric: sample.metric,
          value: sample.value,
          rating: sample.rating,
          navigationType: sample.navigationType,
          userAgent: sample.userAgent,
        },
      })
      .then(() => true)
      .catch(() => false);
  }

  static async rollup(metric: string): Promise<{ p50: number; p75: number; p95: number; samples: number }> {
    const rows = await prisma.kangqoreVisCwvSample.findMany({
      where: { metric },
      select: { value: true },
      take: 5000,
      orderBy: { createdAt: 'desc' },
    });
    if (rows.length === 0) return { p50: 0, p75: 0, p95: 0, samples: 0 };
    const sorted = rows.map((r: { value: number }) => r.value).sort((a: number, b: number) => a - b);
    const at = (p: number) => sorted[Math.floor((sorted.length - 1) * p)];
    return { p50: at(0.5), p75: at(0.75), p95: at(0.95), samples: rows.length };
  }
}
