import { prisma } from '../../lib/prisma';
import { loadServiceIndex, loadSiteRoutes } from '../core/sharedManifests';
import { changedFields, definedOnly, emptyCounts, hasChanges, type ImportCounts } from '../core/seedSupport';
import { EntityImporter } from '../entity-architecture/EntityImporter';
import { buildSeedEntities } from '../entity-architecture/data/seedEntities';
import { buildSeedBlueprints, type SeedBlueprint } from './data/seedBlueprints';

export class BlueprintImporter {
  /**
   * One blueprint per page the manifests list, under its hub. Refuses, and
   * imports nothing, when the manifests disagree.
   */
  static async importSeed(): Promise<ImportCounts & { problems?: string[] }> {
    const services = loadServiceIndex();
    const pages = buildSeedBlueprints(loadSiteRoutes(), services);
    const model = buildSeedEntities(pages.blueprints, services);
    const problems = [...pages.problems, ...model.problems];
    if (problems.length) {
      console.error(`[KangqoreVis] blueprint import refused: ${problems.join('; ')}`);
      return { ...emptyCounts(), problems };
    }
    const hubs = await EntityImporter.importHubs(model.hubs);
    return this.importBlueprints(pages.blueprints, hubs.ids);
  }

  /**
   * New pages start in REVIEW: a published blueprint is listed in /sitemap.xml
   * and llms.txt, so a person decides when that happens. On an existing
   * blueprint only the fields mirrored from the site are refreshed; its status
   * and planning fields are never touched.
   */
  static async importBlueprints(seeds: SeedBlueprint[], hubIds: Map<string, string>): Promise<ImportCounts> {
    const counts = emptyCounts();
    const existing = await prisma.kangqoreVisPageBlueprint.findMany({
      where: { url: { in: seeds.map((s) => s.url) } },
      select: { id: true, url: true, pageName: true, pageType: true, parentHubId: true, metaTitle: true, metaDescription: true },
    });
    const byUrl = new Map(existing.map((b) => [b.url, b]));

    for (const seed of seeds) {
      const mirrored = definedOnly({
        pageName: seed.pageName,
        pageType: seed.pageType,
        parentHubId: seed.hubSlug ? hubIds.get(seed.hubSlug) : undefined,
        metaTitle: seed.metaTitle,
        metaDescription: seed.metaDescription,
      });
      const row = byUrl.get(seed.url);
      if (!row) {
        await prisma.kangqoreVisPageBlueprint.create({
          data: {
            ...seed.planning,
            ...mirrored,
            url: seed.url,
            pageName: seed.pageName,
            status: 'REVIEW',
            source: 'site-routes',
          },
        });
        counts.created++;
        continue;
      }
      const changes = changedFields(row, mirrored);
      if (!hasChanges(changes)) {
        counts.unchanged++;
        continue;
      }
      await prisma.kangqoreVisPageBlueprint.update({ where: { id: row.id }, data: changes });
      counts.updated++;
    }
    return counts;
  }
}
