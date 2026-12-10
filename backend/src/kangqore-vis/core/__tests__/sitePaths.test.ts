import { NON_WEBSITE_PREFIXES, isPublicWebsitePath } from '../sitePaths';

describe('isPublicWebsitePath', () => {
  test.each([
    '/',
    '/services/agentic-ai',
    '/departments/cognition',
    '/about-us',
    '/login',
    '/bids',
    // Segment-aware: a page whose name merely starts with a prefix is a website page.
    '/administration',
    '/kangqore-viewer',
    '/osaka',
  ])('%s is a website page', (path) => {
    expect(isPublicWebsitePath(path)).toBe(true);
  });

  test.each([
    '/kangqore-view',
    '/kangqore-view/admin/systems/vis',
    '/admin',
    '/admin/kangqore-vis/blueprints',
    '/dashboard/client',
    '/os/admin',
    '/dev-admin-login',
    '/auth/callback',
    '/sso/callback',
    '/unauthorized',
    '/api/kangqore-vis/perf/cwv',
    '/assets/index-abc123.js',
    // Routes match case-insensitively, so the boundary does too.
    '/Kangqore-View/Admin',
  ])('%s is not a website page', (path) => {
    expect(isPublicWebsitePath(path)).toBe(false);
  });

  test.each(['', 'services/agentic-ai', null, undefined, 42, {}])('rejects %p', (input) => {
    expect(isPublicWebsitePath(input)).toBe(false);
  });

  test('every prefix is a clean lowercase path', () => {
    for (const prefix of NON_WEBSITE_PREFIXES) {
      expect(prefix).toMatch(/^\/[a-z0-9-]+$/);
    }
  });
});
