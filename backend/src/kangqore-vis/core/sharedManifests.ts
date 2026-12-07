import fs from 'node:fs';
import path from 'node:path';

/**
 * The website's canonical manifests, generated from the frontend's own data:
 *
 *   shared/siteRoutes.json   — scripts/generate-sitemap.mjs   (every indexable route)
 *   shared/serviceIndex.json — scripts/generate-prerender.mjs (the service pages)
 *
 * Read by SitemapService, LlmsTxtGenerator, the soft-404 check in index.ts
 * and the KangqoreVis seeder. In Docker, compose mounts them at /app/shared.
 *
 * Each file is read once. A missing file is remembered too: it cannot appear
 * later in a running container, and the soft-404 check calls this per request.
 */

export interface SiteRoute {
  path: string;
  /** STATIC | DEPARTMENT | SERVICE */
  type: string;
  priority: string;
  changefreq: string;
}

export interface ServiceIndexFaq {
  q: string;
  a: string;
}

export interface ServiceIndexEntry {
  slug: string;
  url: string;
  name: string;
  /** The page's <title>, as the prerender snapshot and the React page render it. */
  title?: string;
  /** Display name of the department, e.g. "Cognition". */
  department: string;
  departmentSlug?: string;
  description: string;
  capabilities: string[];
  faqs: ServiceIndexFaq[];
  method?: { rule: string; detail: string }[];
  dataHandling?: { topic: string; detail: string }[];
}

const CONSEQUENCES: Record<string, string> = {
  'siteRoutes.json':
    '/sitemap.xml falls back to CMS pages, soft-404 detection is off and the VIS seed will not run',
  'serviceIndex.json': 'llms.txt omits the service pages and the VIS seed will not run',
};

const cache = new Map<string, unknown[] | null>();

function candidates(file: string): string[] {
  return [
    path.resolve(__dirname, '../../../../shared', file),
    path.resolve(process.cwd(), 'shared', file),
    path.resolve(process.cwd(), '../shared', file),
  ];
}

function load<T>(file: string, key: string): T[] {
  if (!cache.has(file)) {
    let list: unknown[] | null = null;
    for (const candidate of candidates(file)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
        if (Array.isArray(parsed?.[key]) && parsed[key].length > 0) {
          list = parsed[key];
          break;
        }
      } catch {
        /* try the next candidate */
      }
    }
    if (!list) console.warn(`[sharedManifests] shared/${file} not found — ${CONSEQUENCES[file]}`);
    cache.set(file, list);
  }
  // A copy, so no caller can change what the next caller reads.
  return ((cache.get(file) ?? []) as T[]).slice();
}

export function loadSiteRoutes(): SiteRoute[] {
  return load<SiteRoute>('siteRoutes.json', 'routes');
}

export function loadServiceIndex(): ServiceIndexEntry[] {
  return load<ServiceIndexEntry>('serviceIndex.json', 'services');
}

/** Tests only: forget what was read. */
export function resetManifestCache(): void {
  cache.clear();
}
