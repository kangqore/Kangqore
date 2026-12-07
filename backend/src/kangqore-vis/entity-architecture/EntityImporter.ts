import { prisma } from '../../lib/prisma';
import { loadServiceIndex, loadSiteRoutes } from '../core/sharedManifests';
import { changedFields, definedOnly, emptyCounts, hasChanges, type ImportCounts } from '../core/seedSupport';
import { buildSeedBlueprints } from '../content-mapping/data/seedBlueprints';
import { buildSeedEntities, type SeedEntity, type SeedHub, type SeedSpoke } from './data/seedEntities';

export interface EntityImportResult {
  entities: ImportCounts;
  hubs: ImportCounts;
  spokes: ImportCounts;
  /** Set when the manifests disagree; nothing was imported. */
  problems?: string[];
}

export class EntityImporter {
  /** Entities, hubs and spokes for the site the manifests describe. */
  static async importSeed(): Promise<EntityImportResult> {
    const services = loadServiceIndex();
    const pages = buildSeedBlueprints(loadSiteRoutes(), services);
    const model = buildSeedEntities(pages.blueprints, services);
    const problems = [...pages.problems, ...model.problems];
    if (problems.length) {
      console.error(`[KangqoreVis] entity import refused: ${problems.join('; ')}`);
      return { entities: emptyCounts(), hubs: emptyCounts(), spokes: emptyCounts(), problems };
    }
    const hubs = await this.importHubs(model.hubs);
    const entities = await this.importEntities(model.entities);
    const spokes = await this.importSpokes(model.spokes, hubs.ids);
    return { entities, hubs: hubs.counts, spokes };
  }

  /** Creates or refreshes the hubs; returns their ids by slug. */
  static async importHubs(seeds: SeedHub[]): Promise<{ counts: ImportCounts; ids: Map<string, string> }> {
    const counts = emptyCounts();
    const ids = new Map<string, string>();
    const existing = await prisma.kangqoreVisHub.findMany({ where: { slug: { in: seeds.map((h) => h.slug) } } });
    const bySlug = new Map(existing.map((h) => [h.slug, h]));

    for (const seed of seeds) {
      const row = bySlug.get(seed.slug);
      if (!row) {
        const created = await prisma.kangqoreVisHub.create({ data: seed });
        ids.set(seed.slug, created.id);
        counts.created++;
        continue;
      }
      ids.set(seed.slug, row.id);
      const changes = changedFields(row, { name: seed.name, category: seed.category, url: seed.url });
      if (!hasChanges(changes)) {
        counts.unchanged++;
        continue;
      }
      await prisma.kangqoreVisHub.update({ where: { id: row.id }, data: changes });
      counts.updated++;
    }
    return { counts, ids };
  }

  /** sameAs and proofPoints are set on creation only: editors own them afterwards. */
  static async importEntities(seeds: SeedEntity[]): Promise<ImportCounts> {
    const counts = emptyCounts();
    const existing = await prisma.kangqoreVisEntity.findMany({ where: { slug: { in: seeds.map((e) => e.slug) } } });
    const bySlug = new Map(existing.map((e) => [e.slug, e]));

    for (const seed of seeds) {
      const mirrored = definedOnly({
        name: seed.name,
        description: seed.description,
        category: seed.category,
        url: seed.url,
        schemaType: seed.schemaType,
      });
      const row = bySlug.get(seed.slug);
      if (!row) {
        await prisma.kangqoreVisEntity.create({
          data: { slug: seed.slug, ...mirrored, name: seed.name, sameAs: seed.sameAs ?? [], proofPoints: seed.proofPoints ?? [] },
        });
        counts.created++;
        continue;
      }
      const changes = changedFields(row, mirrored);
      if (!hasChanges(changes)) {
        counts.unchanged++;
        continue;
      }
      await prisma.kangqoreVisEntity.update({ where: { id: row.id }, data: changes });
      counts.updated++;
    }
    return counts;
  }

  /**
   * Creates or refreshes the spokes and links each to its page's blueprint.
   * Links are only added: one an editor made is never removed.
   */
  static async importSpokes(seeds: SeedSpoke[], hubIds: Map<string, string>): Promise<ImportCounts> {
    const counts = emptyCounts();
    const blueprints = await prisma.kangqoreVisPageBlueprint.findMany({
      where: { url: { in: seeds.map((s) => s.url) } },
      select: { id: true, url: true },
    });
    const blueprintIdByUrl = new Map(blueprints.map((b) => [b.url, b.id]));
    const existing = await prisma.kangqoreVisSpoke.findMany({
      where: { slug: { in: seeds.map((s) => s.slug) } },
      include: { blueprints: { select: { id: true } } },
    });
    const bySlug = new Map(existing.map((s) => [s.slug, s]));

    for (const seed of seeds) {
      const hubId = hubIds.get(seed.hubSlug);
      if (!hubId) throw new Error(`spoke "${seed.slug}": hub "${seed.hubSlug}" was not imported`);
      const blueprintId = blueprintIdByUrl.get(seed.url);
      const row = bySlug.get(seed.slug);
      if (!row) {
        await prisma.kangqoreVisSpoke.create({
          data: {
            slug: seed.slug,
            name: seed.name,
            hubId,
            url: seed.url,
            ...(blueprintId ? { blueprints: { connect: { id: blueprintId } } } : {}),
          },
        });
        counts.created++;
        continue;
      }
      const changes = changedFields(row, { name: seed.name, hubId, url: seed.url });
      const link = blueprintId && !row.blueprints.some((b) => b.id === blueprintId);
      if (!hasChanges(changes) && !link) {
        counts.unchanged++;
        continue;
      }
      await prisma.kangqoreVisSpoke.update({
        where: { id: row.id },
        data: { ...changes, ...(link ? { blueprints: { connect: { id: blueprintId } } } : {}) },
      });
      counts.updated++;
    }
    return counts;
  }
}
