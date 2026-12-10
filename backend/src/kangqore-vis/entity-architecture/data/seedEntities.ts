import type { KangqoreVisSchemaKind } from '@prisma/client';
import type { ServiceIndexEntry } from '../../core/sharedManifests';
import { INDUSTRIES_HUB_SLUG, type SeedBlueprint } from '../../content-mapping/data/seedBlueprints';

// Entities, hubs and spokes, derived from the generated page blueprints so a
// department, service or industry carries the same name and URL everywhere.
//
//   entities: Kangqore, eQORE, and one per department, service and industry page
//   hubs:     one per department page, plus one for the industries
//   spokes:   one per service (under its department) and per industry page,
//             each linked to that page's blueprint by URL

export interface SeedEntity {
  slug: string;
  name: string;
  description?: string;
  category: 'company' | 'product' | 'department' | 'service' | 'industry';
  url?: string;
  schemaType?: KangqoreVisSchemaKind;
  sameAs?: string[];
  proofPoints?: string[];
}

export interface SeedHub {
  slug: string;
  name: string;
  category: 'department' | 'industry';
  url: string;
}

export interface SeedSpoke {
  slug: string;
  name: string;
  hubSlug: string;
  /** The page this spoke stands for; it links to the blueprint with this URL. */
  url: string;
}

export interface EntitySeed {
  entities: SeedEntity[];
  hubs: SeedHub[];
  spokes: SeedSpoke[];
  problems: string[];
}

const KANGQORE: SeedEntity = {
  slug: 'kangqore',
  name: 'Kangqore',
  description: 'Value-driven IT company for enterprise digital transformation.',
  category: 'company',
  url: '/',
  schemaType: 'ORGANIZATION',
  sameAs: ['https://www.linkedin.com/company/kangqore', 'https://x.com/kangqore'],
};

const EQORE: SeedEntity = {
  slug: 'eqore',
  name: 'eQORE',
  description: 'Kangqore proprietary AI platform.',
  category: 'product',
  url: '/eqore',
  schemaType: 'PRODUCT',
};

const INDUSTRIES_HUB: SeedHub = {
  slug: INDUSTRIES_HUB_SLUG,
  name: 'Industries',
  category: 'industry',
  // A real page (frontend/src/routes/industryRoutes.jsx), though the sitemap
  // does not list it yet.
  url: '/industries',
};

const lastSegment = (url: string) => url.split('/').filter(Boolean).pop() ?? '';

export function buildSeedEntities(blueprints: SeedBlueprint[], services: ServiceIndexEntry[]): EntitySeed {
  const problems: string[] = [];
  const entities: SeedEntity[] = [KANGQORE];
  const hubs: SeedHub[] = [];
  const spokes: SeedSpoke[] = [];
  const serviceByUrl = new Map(services.map((s) => [s.url, s]));

  for (const b of blueprints) {
    const slug = lastSegment(b.url);
    if (b.pageType === 'DEPARTMENT') {
      entities.push({ slug, name: b.pageName, category: 'department', url: b.url, schemaType: 'SERVICE' });
      hubs.push({ slug, name: b.pageName, category: 'department', url: b.url });
    } else if (b.pageType === 'SERVICE') {
      entities.push({
        slug,
        name: b.pageName,
        description: serviceByUrl.get(b.url)?.description || undefined,
        category: 'service',
        url: b.url,
        schemaType: 'SERVICE',
      });
      if (b.hubSlug) spokes.push({ slug, name: b.pageName, hubSlug: b.hubSlug, url: b.url });
    } else if (b.pageType === 'INDUSTRY') {
      const industrySlug = `industry-${slug}`;
      entities.push({ slug: industrySlug, name: b.pageName, category: 'industry', url: b.url });
      spokes.push({ slug: industrySlug, name: b.pageName, hubSlug: INDUSTRIES_HUB_SLUG, url: b.url });
    }
  }

  if (blueprints.some((b) => b.url === EQORE.url)) entities.push(EQORE);
  if (spokes.some((s) => s.hubSlug === INDUSTRIES_HUB_SLUG)) hubs.push(INDUSTRIES_HUB);

  const duplicates = (slugs: string[]) => slugs.filter((s, i) => slugs.indexOf(s) !== i);
  for (const s of duplicates(entities.map((e) => e.slug))) problems.push(`entity slug "${s}" is used twice`);
  for (const s of duplicates(hubs.map((h) => h.slug))) problems.push(`hub slug "${s}" is used twice`);
  for (const s of duplicates(spokes.map((s) => s.slug))) problems.push(`spoke slug "${s}" is used twice`);
  const hubSlugs = new Set(hubs.map((h) => h.slug));
  for (const s of spokes) {
    if (!hubSlugs.has(s.hubSlug)) problems.push(`spoke "${s.slug}" names hub "${s.hubSlug}", which does not exist`);
  }

  return { entities, hubs, spokes, problems };
}
