import { prisma } from '../../lib/prisma';
import { KangqoreVisRegistry } from './KangqoreVisRegistry';
import { loadServiceIndex, loadSiteRoutes, type SiteRoute } from './sharedManifests';
import { emptyCounts, type ImportCounts } from './seedSupport';
import { registerDataSources, DataSourceRegistry } from '../data-sources';
import { buildSeedBlueprints } from '../content-mapping/data/seedBlueprints';
import { BlueprintImporter } from '../content-mapping/BlueprintImporter';
import { buildSeedEntities } from '../entity-architecture/data/seedEntities';
import { EntityImporter } from '../entity-architecture/EntityImporter';
import { FaqBank } from '../ai-answerability/FaqBank';

export interface SeedReport {
  ran: boolean;
  /** Why nothing was written. */
  refused?: string[];
  dataSources: number;
  hubs: ImportCounts;
  blueprints: ImportCounts;
  entities: ImportCounts;
  spokes: ImportCounts;
  faqs: { kb: ImportCounts; services: ImportCounts & { skipped: number } };
  cwvSamplesLinked: number;
}

const emptyReport = (): SeedReport => ({
  ran: false,
  dataSources: 0,
  hubs: emptyCounts(),
  blueprints: emptyCounts(),
  entities: emptyCounts(),
  spokes: emptyCounts(),
  faqs: { kb: emptyCounts(), services: { ...emptyCounts(), skipped: 0 } },
  cwvSamplesLinked: 0,
});

/**
 * Seeds KangqoreVis from the website's manifests (shared/siteRoutes.json and
 * shared/serviceIndex.json): data sources, hubs, one blueprint per page,
 * entities, spokes, FAQs, then links existing page-speed samples to their
 * pages. Idempotent: a second run writes nothing.
 *
 * Run by `npm run kangqore-vis:seed`, and at boot when a page on the site has
 * no blueprint yet. When the manifests are missing or disagree it writes
 * nothing at all, rather than a partial site.
 */
export class KangqoreVisSeeder {
  static async run(): Promise<SeedReport> {
    const report = emptyReport();
    const services = loadServiceIndex();
    const pages = buildSeedBlueprints(loadSiteRoutes(), services);
    const model = buildSeedEntities(pages.blueprints, services);
    const problems = [...pages.problems, ...model.problems];
    if (problems.length) {
      console.error(`[KangqoreVis] seed refused, nothing written: ${problems.join('; ')}`);
      return { ...report, refused: problems };
    }
    if (pages.unnamed.length) {
      console.warn(`[KangqoreVis] no listed name for ${pages.unnamed.join(', ')}; named from the path`);
    }

    if (KangqoreVisRegistry.listAdapters().length === 0) registerDataSources();
    await DataSourceRegistry.ensurePersistedRecords();
    report.dataSources = KangqoreVisRegistry.listAdapters().length;

    // Hubs first: blueprints and spokes point at them.
    const hubs = await EntityImporter.importHubs(model.hubs);
    report.hubs = hubs.counts;
    report.blueprints = await BlueprintImporter.importBlueprints(pages.blueprints, hubs.ids);
    report.entities = await EntityImporter.importEntities(model.entities);
    report.spokes = await EntityImporter.importSpokes(model.spokes, hubs.ids);
    report.faqs.kb = await FaqBank.importFromKB();
    report.faqs.services = await FaqBank.importFromServiceIndex(services);
    report.cwvSamplesLinked = await this.linkCwvSamples();
    report.ran = true;
    return report;
  }

  /**
   * Links page-speed samples to the blueprint for their URL. New samples are
   * linked at ingest; this catches the ones recorded before their page had a
   * blueprint. A sample that already has a link keeps it.
   */
  static async linkCwvSamples(): Promise<number> {
    return prisma.$executeRaw`
      UPDATE kangqore_vis_cwv_samples AS s
         SET "blueprintId" = b.id
        FROM kangqore_vis_page_blueprints AS b
       WHERE s."blueprintId" IS NULL
         AND s.url = b.url`;
  }

  /** Manifest routes with no blueprint. */
  static async missingRoutes(routes: SiteRoute[]): Promise<string[]> {
    const paths = routes.map((r) => r.path);
    const present = await prisma.kangqoreVisPageBlueprint.findMany({
      where: { url: { in: paths } },
      select: { url: true },
    });
    const have = new Set(present.map((b) => b.url));
    return paths.filter((p) => !have.has(p));
  }

  /**
   * At boot: seeds when a page on the site has no blueprint, which covers an
   * empty database and a page added to the site since the last seed. Returns
   * null when everything is already in step.
   */
  static async runIfNeeded(): Promise<SeedReport | null> {
    const routes = loadSiteRoutes();
    if (!routes.length || !loadServiceIndex().length) {
      console.error('[KangqoreVis] seed skipped: the shared/ site manifests are missing');
      return { ...emptyReport(), refused: ['site manifests missing'] };
    }
    const missing = await this.missingRoutes(routes);
    if (!missing.length) return null;
    return this.run();
  }

  static summarize(r: SeedReport): string {
    if (!r.ran) return `[KangqoreVis] seed did not run: ${(r.refused ?? []).join('; ')}`;
    const c = (x: ImportCounts) => `${x.created} new, ${x.updated} updated, ${x.unchanged} unchanged`;
    return [
      '[KangqoreVis] seeded from the site manifests:',
      `pages ${c(r.blueprints)};`,
      `hubs ${c(r.hubs)};`,
      `entities ${c(r.entities)};`,
      `spokes ${c(r.spokes)};`,
      `FAQs ${r.faqs.kb.created + r.faqs.services.created} new` +
        (r.faqs.services.skipped ? ` (${r.faqs.services.skipped} skipped);` : ';'),
      `${r.cwvSamplesLinked} page-speed samples linked`,
    ].join(' ');
  }
}
