// Pure logic for the Google Search Console adapter: the date window, how API
// rows become OutcomeRecords, and how the Overview totals are computed. Kept
// apart from GoogleSearchConsole.ts so it can be tested without Google or a
// database; the first real sync is the only test of the API itself.

import type { OutcomeRecord } from '../OutcomeRecord';

export const GSC_SOURCE = 'google-search-console';
export const GSC_METRICS = ['IMPRESSIONS', 'CLICKS', 'CTR', 'POSITION'] as const;
export type GscMetric = (typeof GSC_METRICS)[number];

/** The subject of whole-site rows; page rows use the page path. */
export const SITE_SUBJECT = '*';
export const GSC_WINDOW_DAYS = 28;
/** Search Console data arrives a day or two late, so the window ends this many days ago. */
export const GSC_LAG_DAYS = 2;

/** A row of searchanalytics.query (searchconsole v1 Schema$ApiDataRow). */
export interface GscRow {
  keys?: string[] | null;
  clicks?: number | null;
  impressions?: number | null;
  ctr?: number | null;
  position?: number | null;
}

/** An env var usually holds the key's newlines as the two characters `\n`. */
export function unescapePrivateKey(key: string): string {
  return key.replace(/\\n/g, '\n');
}

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** The rolling window: `days` days ending `lagDays` before `now`, as UTC dates. */
export function gscWindow(now: Date, days = GSC_WINDOW_DAYS, lagDays = GSC_LAG_DAYS): { startDate: string; endDate: string } {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - lagDays));
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return { startDate: isoDay(start), endDate: isoDay(end) };
}

const VALUE: Record<GscMetric, (r: GscRow) => number | null | undefined> = {
  IMPRESSIONS: (r) => r.impressions,
  CLICKS: (r) => r.clicks,
  CTR: (r) => r.ctr,
  POSITION: (r) => r.position,
};

function recordsFor(date: string, subject: string, row: GscRow, blueprintId?: string): OutcomeRecord[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  const measuredAt = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(measuredAt.getTime())) return [];
  const out: OutcomeRecord[] = [];
  for (const metric of GSC_METRICS) {
    const value = VALUE[metric](row);
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    out.push({
      metric,
      value,
      measuredAt,
      subject,
      ...(blueprintId ? { blueprintId } : {}),
      dedupeKey: `gsc:${subject}:${date}:${metric}`,
    });
  }
  return out;
}

/** Rows queried by `date`, aggregated by property: the whole site, per day. */
export function siteRecords(rows: GscRow[]): OutcomeRecord[] {
  return rows.flatMap((row) => {
    const date = row.keys?.[0];
    return date ? recordsFor(date, SITE_SUBJECT, row) : [];
  });
}

/**
 * The path of a Search Console page URL, or null when the URL is not part of
 * the property. A domain property ("sc-domain:kangqore.com") covers the domain
 * and its subdomains; a URL-prefix property ("https://kangqore.com/") covers
 * URLs that start with it. The path has no trailing slash, as blueprint URLs do.
 */
export function pagePath(pageUrl: string, siteUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(pageUrl);
  } catch {
    return null;
  }
  if (siteUrl.startsWith('sc-domain:')) {
    const domain = siteUrl.slice('sc-domain:'.length).toLowerCase();
    const host = url.hostname.toLowerCase();
    if (host !== domain && !host.endsWith(`.${domain}`)) return null;
  } else if (!pageUrl.startsWith(siteUrl)) {
    return null;
  }
  const path = url.pathname.replace(/\/+$/, '');
  return path === '' ? '/' : path;
}

/** Rows queried by `date,page`: each page, per day, linked to its blueprint by path. */
export function pageRecords(
  rows: GscRow[],
  siteUrl: string,
  blueprintIdByPath: Map<string, string>,
): { records: OutcomeRecord[]; skipped: number } {
  const records: OutcomeRecord[] = [];
  let skipped = 0;
  for (const row of rows) {
    const [date, page] = row.keys ?? [];
    const path = date && page ? pagePath(page, siteUrl) : null;
    if (!date || !path) {
      skipped++;
      continue;
    }
    records.push(...recordsFor(date, path, row, blueprintIdByPath.get(path)));
  }
  return { records, skipped };
}

export interface SearchTotals {
  impressions: number;
  clicks: number;
  /** Average position weighted by each day's impressions; null without impressions. */
  position: number | null;
  days: number;
}

/** Totals over whole-site rows: sums of impressions and clicks, weighted position. */
export function searchTotals(rows: { metric: string; value: number; measuredAt: Date }[]): SearchTotals {
  const byDay = new Map<string, { impressions?: number; position?: number }>();
  let impressions = 0;
  let clicks = 0;
  for (const r of rows) {
    const day = isoDay(r.measuredAt);
    const entry = byDay.get(day) ?? {};
    if (r.metric === 'IMPRESSIONS') {
      impressions += r.value;
      entry.impressions = r.value;
    } else if (r.metric === 'CLICKS') {
      clicks += r.value;
    } else if (r.metric === 'POSITION') {
      entry.position = r.value;
    }
    byDay.set(day, entry);
  }
  let weighted = 0;
  let weight = 0;
  for (const d of byDay.values()) {
    if (d.impressions && d.position !== undefined) {
      weighted += d.position * d.impressions;
      weight += d.impressions;
    }
  }
  return {
    impressions,
    clicks,
    position: weight > 0 ? Math.round((weighted / weight) * 10) / 10 : null,
    days: byDay.size,
  };
}
