import { loadServiceIndex, loadSiteRoutes, type ServiceIndexEntry, type SiteRoute } from '../../core/sharedManifests';
import { buildSeedBlueprints, INDUSTRIES_HUB_SLUG } from '../data/seedBlueprints';
import { CANONICAL_DEPARTMENTS } from '../../priority-registry/data/canonicalTaxonomy';

// The generator runs against the committed manifests in shared/, so a change
// to the site's routes or services that the seed cannot model fails here.
describe('buildSeedBlueprints — committed manifests', () => {
  const routes = loadSiteRoutes();
  const services = loadServiceIndex();
  const seed = buildSeedBlueprints(routes, services);
  const byType = (t: string) => seed.blueprints.filter((b) => b.pageType === t);

  it('reads both manifests', () => {
    expect(routes.length).toBeGreaterThan(0);
    expect(services.length).toBeGreaterThan(0);
  });

  it('finds no inconsistencies and names every page explicitly', () => {
    expect(seed.problems).toEqual([]);
    expect(seed.unnamed).toEqual([]);
  });

  it('has one blueprint per manifest route, and no other URL', () => {
    const urls = seed.blueprints.map((b) => b.url);
    expect(urls).toEqual(routes.map((r) => r.path));
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls).toHaveLength(106);
  });

  it('types the pages: 62 services, 6 departments, 12 industries, 26 others', () => {
    expect(byType('SERVICE')).toHaveLength(62);
    expect(byType('DEPARTMENT')).toHaveLength(6);
    expect(byType('INDUSTRY')).toHaveLength(12);
    expect(seed.blueprints.length - 62 - 6 - 12).toBe(26);
    expect(byType('HOME').map((b) => b.url)).toEqual(['/']);
    expect(byType('LEGAL').map((b) => b.url).sort()).toEqual(['/accessibility', '/cookies', '/privacy', '/terms']);
  });

  it('carries none of the old seed: no /department/ URLs and no stale counts', () => {
    expect(seed.blueprints.filter((b) => b.url.startsWith('/department/'))).toEqual([]);
    const text = JSON.stringify(seed.blueprints);
    expect(text).not.toMatch(/15 departments|61\+? services/i);
  });

  it('puts each service under its own department hub, from the service index', () => {
    const departments = new Set(byType('DEPARTMENT').map((b) => b.url.split('/')[2]));
    for (const b of byType('SERVICE')) {
      const entry = services.find((s) => s.url === b.url) as ServiceIndexEntry;
      expect(b.hubSlug).toBe(entry.departmentSlug);
      expect(departments.has(b.hubSlug as string)).toBe(true);
    }
  });

  it('puts every industry under the industries hub, and nothing else there', () => {
    expect(byType('INDUSTRY').every((b) => b.hubSlug === INDUSTRIES_HUB_SLUG)).toBe(true);
    const others = seed.blueprints.filter((b) => b.pageType !== 'SERVICE' && b.pageType !== 'INDUSTRY');
    expect(others.filter((b) => b.hubSlug !== undefined)).toEqual([]);
  });

  it('mirrors title and description for services only', () => {
    for (const b of byType('SERVICE')) {
      const entry = services.find((s) => s.url === b.url) as ServiceIndexEntry;
      expect(b.pageName).toBe(entry.name);
      expect(b.metaTitle).toBe(entry.title);
      expect(b.metaDescription).toBe(entry.description);
    }
    const others = seed.blueprints.filter((b) => b.pageType !== 'SERVICE');
    expect(others.filter((b) => b.metaTitle !== undefined || b.metaDescription !== undefined)).toEqual([]);
  });

  it('names departments as the canonical taxonomy does, consistent with the service index', () => {
    for (const b of byType('DEPARTMENT')) {
      const slug = b.url.split('/')[2];
      expect(b.pageName).toBe(CANONICAL_DEPARTMENTS.find((d) => d.slug === slug)?.name);
      const shortName = services.find((s) => s.departmentSlug === slug)?.department;
      expect(b.pageName).toBe(`Kangqore ${shortName}`);
    }
  });

  it('keeps the planning of the five hand-planned pages', () => {
    const planned = seed.blueprints.filter((b) => b.planning).map((b) => b.url).sort();
    expect(planned).toEqual(['/', '/about-us', '/careers', '/contact', '/services']);
    const home = seed.blueprints.find((b) => b.url === '/');
    expect(home?.planning).toMatchObject({ searchIntent: 'LEARN_EVALUATE_HIRE', ctaKind: 'BOOK_CONSULTATION' });
  });
});

describe('buildSeedBlueprints — inconsistent manifests', () => {
  const route = (path: string, type: string): SiteRoute => ({ path, type, priority: '0.5', changefreq: 'monthly' });
  const service = (slug: string, departmentSlug: string): ServiceIndexEntry => ({
    slug,
    url: `/services/${slug}`,
    name: slug,
    title: `${slug} | Kangqore`,
    department: departmentSlug,
    departmentSlug,
    description: 'd',
    capabilities: [],
    faqs: [],
  });

  it('reports a service route missing from the service index', () => {
    const seed = buildSeedBlueprints(
      [route('/departments/cognition', 'DEPARTMENT'), route('/services/new-thing', 'SERVICE')],
      [],
    );
    expect(seed.problems).toEqual(
      expect.arrayContaining([
        'serviceIndex.json has no services',
        '/services/new-thing has no entry in serviceIndex.json',
      ]),
    );
  });

  it('reports a service whose department has no page, and an indexed service with no route', () => {
    const seed = buildSeedBlueprints(
      [route('/departments/cognition', 'DEPARTMENT'), route('/services/a', 'SERVICE')],
      [service('a', 'atlantis'), service('b', 'cognition')],
    );
    expect(seed.problems).toEqual([
      '/services/a belongs to no department page (department "atlantis")',
      'serviceIndex.json lists /services/b, which siteRoutes.json does not',
    ]);
  });

  it('names an unlisted page from its path and reports it', () => {
    const seed = buildSeedBlueprints([route('/brand-new-page', 'STATIC')], [service('x', 'y')]);
    expect(seed.blueprints[0]).toMatchObject({ pageName: 'Brand New Page', pageType: 'OTHER' });
    expect(seed.unnamed).toEqual(['/brand-new-page']);
  });

  it('reports an empty route manifest', () => {
    expect(buildSeedBlueprints([], [service('x', 'y')]).problems).toContain('siteRoutes.json has no routes');
  });
});
