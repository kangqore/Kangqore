/**
 * The public-website boundary.
 *
 * This SPA serves the public website AND everything that is not the website:
 * the OS (/kangqore-view), admin tools, and the auth and SSO flows. Website
 * telemetry — page speed and visitor tracking — must only ever describe public
 * website pages. Before this boundary existed, 38% of all page-speed samples
 * were OS pages, and staff showed up as "live visitors".
 *
 * KEEP IN SYNC with backend/src/kangqore-vis/core/sitePaths.ts:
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
];

/**
 * True when `pathname` is a public website page. Matches whole path segments:
 * `/admin` and `/admin/x` are excluded, `/administration` is not. Routes match
 * case-insensitively, so the check does too.
 */
export function isPublicWebsitePath(pathname) {
  if (typeof pathname !== 'string' || !pathname.startsWith('/')) return false;
  const path = pathname.toLowerCase();
  return !NON_WEBSITE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/**
 * The path this page load started on. Read from the navigation entry (the
 * document's URL after any server redirect) rather than the current location,
 * so it is right however late this module is evaluated.
 */
function readLandingPath() {
  if (typeof window === 'undefined') return '';
  try {
    const [nav] = performance.getEntriesByType('navigation');
    if (nav && nav.name) return new URL(nav.name).pathname;
  } catch {
    /* fall back to the current location */
  }
  return window.location.pathname;
}

export const LANDING_PATH = readLandingPath();

/**
 * True while this page load counts as a website visit: it started on a website
 * page and the user is still on one. A session that starts inside the OS is not
 * a website visit, even if it later opens a website page.
 */
export function isOnWebsite() {
  if (typeof window === 'undefined') return false;
  return isPublicWebsitePath(LANDING_PATH) && isPublicWebsitePath(window.location.pathname);
}
