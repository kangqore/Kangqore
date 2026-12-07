/**
 * The public-website boundary: which paths are website pages.
 *
 * The frontend applies this before sending page-speed or visitor telemetry;
 * the backend applies it again at ingest, so a stale or hand-crafted client
 * cannot file OS pages as website data.
 *
 * KEEP IN SYNC with frontend/src/lib/sitePaths.js:
 * `npm run audit:site-paths` fails the build when the two lists differ.
 */
export const NON_WEBSITE_PREFIXES = [
  '/kangqore-view',
  '/admin',
  '/dashboard',
  '/os',
  '/dev-admin-login',
  '/auth',
  '/sso',
  '/unauthorized',
  '/api',
  '/assets',
] as const;

/**
 * True when `pathname` is a public website page. Matches whole path segments:
 * `/admin` and `/admin/x` are excluded, `/administration` is not. Routes match
 * case-insensitively, so the check does too.
 */
export function isPublicWebsitePath(pathname: unknown): boolean {
  if (typeof pathname !== 'string' || !pathname.startsWith('/')) return false;
  const path = pathname.toLowerCase();
  return !NON_WEBSITE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}
