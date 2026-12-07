import { loadServiceIndex, loadSiteRoutes } from '../../core/sharedManifests';
import { buildSeedBlueprints, INDUSTRIES_HUB_SLUG } from '../../content-mapping/data/seedBlueprints';
import { buildSeedEntities } from '../data/seedEntities';

describe('buildSeedEntities — committed manifests', () => {
  const services = loadServiceIndex();
  const pages = buildSeedBlueprints(loadSiteRoutes(), services);
  const model = buildSeedEntities(pages.blueprints, services);
  const count = (category: string) => model.entities.filter((e) => e.category === category).length;

  it('finds no problems', () => {
    expect(model.problems).toEqual([]);
  });

  it('has 82 entities: Kangqore, eQORE, 6 departments, 62 services, 12 industries', () => {
    expect(model.entities).toHaveLength(82);
    expect([count('company'), count('product'), count('department'), count('service'), count('industry')]).toEqual([
      1, 1, 6, 62, 12,
    ]);
    expect(new Set(model.entities.map((e) => e.slug)).size).toBe(82);
  });

  it('has a hub per department plus the industries hub', () => {
    expect(model.hubs.map((h) => h.slug).sort()).toEqual(
      ['cognition', 'foundry', 'growth', INDUSTRIES_HUB_SLUG, 'platforms', 'reimagine', 'shield'].sort(),
    );
  });

  it('has a spoke per service and per industry, each under an existing hub and pointing at a page', () => {
    expect(model.spokes).toHaveLength(74);
    const hubs = new Set(model.hubs.map((h) => h.slug));
    const pageUrls = new Set(pages.blueprints.map((b) => b.url));
    for (const spoke of model.spokes) {
      expect(hubs.has(spoke.hubSlug)).toBe(true);
      expect(pageUrls.has(spoke.url)).toBe(true);
    }
    expect(model.spokes.filter((s) => s.hubSlug === INDUSTRIES_HUB_SLUG)).toHaveLength(12);
  });

  it('uses the live industry slugs, not the old seed slugs', () => {
    const industries = model.entities.filter((e) => e.category === 'industry').map((e) => e.slug);
    expect(industries).toEqual(expect.arrayContaining(['industry-media-technology', 'industry-travel-hospitality', 'industry-energy-utilities']));
    expect(industries).not.toEqual(expect.arrayContaining(['industry-media']));
  });

  it('gives each entity the same name and URL as its page', () => {
    const pageByUrl = new Map(pages.blueprints.map((b) => [b.url, b]));
    for (const e of model.entities.filter((x) => ['department', 'service', 'industry'].includes(x.category))) {
      expect(pageByUrl.get(e.url as string)?.pageName).toBe(e.name);
    }
  });
});
