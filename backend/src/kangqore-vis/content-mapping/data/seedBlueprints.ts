import type {
  KangqoreVisPageType,
  KangqoreVisSearchIntent,
  KangqoreVisCtaKind,
  KangqoreVisSchemaKind,
} from '@prisma/client';
import type { ServiceIndexEntry, SiteRoute } from '../../core/sharedManifests';
import { CANONICAL_DEPARTMENTS, CANONICAL_SERVICES } from '../../priority-registry/data/canonicalTaxonomy';

// Page blueprints generated from the website's own manifests: one per route in
// shared/siteRoutes.json, named from shared/serviceIndex.json for services.
//
// This replaced a hand-copied list that had drifted into a plausible but wrong
// site: 15 departments that no longer exist under /department/<old-slug>,
// three wrong industry slugs and no service pages at all. Generating the seed
// from the manifests the sitemap is built from keeps the two from diverging.

/** Hub shared by every industry page. A department's hub uses the department slug. */
export const INDUSTRIES_HUB_SLUG = 'industries';

/** Editorial planning. Written when a blueprint is created, then owned by its editors. */
export interface PlanningFields {
  primaryKeyword?: string;
  secondaryKeywords?: string[];
  targetBuyer?: string;
  searchIntent?: KangqoreVisSearchIntent;
  aiIntent?: string;
  problemSolved?: string;
  businessOutcome?: string;
  faqRequired?: boolean;
  schemaRequired?: KangqoreVisSchemaKind[];
  ctaKind?: KangqoreVisCtaKind;
  conversionGoal?: string;
}

/**
 * A page as the live site defines it. Every field set here is mirrored: the
 * importer refreshes it on each run. A field left undefined is never touched
 * on an existing blueprint, so an editor's value survives re-imports.
 */
export interface SeedBlueprint {
  url: string;
  pageName: string;
  pageType: KangqoreVisPageType;
  /** Hub the page belongs under: a department slug or INDUSTRIES_HUB_SLUG. */
  hubSlug?: string;
  /** Services only, the one place a canonical source exists: the page's <title>. */
  metaTitle?: string;
  /** Services only: the page's meta description. */
  metaDescription?: string;
  planning?: PlanningFields;
}

export interface BlueprintSeed {
  blueprints: SeedBlueprint[];
  /** Inconsistencies between the manifests. The seeder refuses to run while any exist. */
  problems: string[];
  /** Routes with no listed name, named from their path instead. */
  unnamed: string[];
}

// Names as the site's navigation and page headings show them, checked against
// the production build on 2026-12-07.
const STATIC_PAGES: Record<string, { name: string; type: KangqoreVisPageType }> = {
  '/': { name: 'Home', type: 'HOME' },
  '/about-us': { name: 'About Us', type: 'COMPANY' },
  '/contact': { name: 'Contact', type: 'CONTACT' },
  '/careers': { name: 'Careers', type: 'CAREERS' },
  '/partners': { name: 'Partners', type: 'COMPANY' },
  '/values': { name: 'Values', type: 'COMPANY' },
  '/leadership': { name: 'Leadership', type: 'COMPANY' },
  '/testimonials': { name: 'Testimonials', type: 'COMPANY' },
  '/eqore': { name: 'eQORE', type: 'OTHER' },
  '/insights': { name: 'Insights', type: 'INSIGHT' },
  '/case-studies': { name: 'Case Studies', type: 'CASE_STUDY' },
  '/blogs': { name: 'Blogs', type: 'BLOG' },
  '/white-paper': { name: 'White Paper', type: 'WHITE_PAPER' },
  '/news': { name: 'News', type: 'OTHER' },
  '/events': { name: 'Events', type: 'EVENT' },
  '/brochures': { name: 'Brochures', type: 'BROCHURE' },
  '/communities': { name: 'Communities', type: 'COMPANY' },
  '/investors': { name: 'Investors', type: 'COMPANY' },
  '/brand-identity': { name: 'Brand Identity', type: 'COMPANY' },
  '/location': { name: 'Location', type: 'COMPANY' },
  '/departments': { name: 'Departments', type: 'OTHER' },
  '/services': { name: 'Services', type: 'OTHER' },
  '/privacy': { name: 'Privacy Policy', type: 'LEGAL' },
  '/terms': { name: 'Terms & Conditions', type: 'LEGAL' },
  '/cookies': { name: 'Cookie Policy', type: 'LEGAL' },
  '/accessibility': { name: 'Accessibility Statement', type: 'LEGAL' },
};

/** The header's industry menu labels. */
const INDUSTRY_NAMES: Record<string, string> = {
  banking: 'Banking',
  insurance: 'Insurance',
  edtech: 'EdTech',
  healthcare: 'Healthcare',
  'life-science': 'Life Science',
  'media-technology': 'Media & Technology',
  retail: 'Retail',
  'travel-hospitality': 'Travel & Hospitality',
  'energy-utilities': 'Energy & Utilities',
  manufacturing: 'Manufacturing',
  'information-services': 'Information Services',
  'consumer-goods': 'Consumer Goods',
};

// The original hand-planned pages. Their meta text is gone: it described
// "15 departments and 61+ services", and the live pages set their own.
const PLANNING_BY_URL: Record<string, PlanningFields> = {
  '/': {
    primaryKeyword: 'enterprise digital transformation',
    secondaryKeywords: ['enterprise AI', 'cloud engineering', 'AI consulting'],
    targetBuyer: 'CXO, CTO',
    searchIntent: 'LEARN_EVALUATE_HIRE',
    aiIntent: 'Which company offers enterprise AI and digital transformation?',
    problemSolved: 'Fragmented digital initiatives across enterprise functions',
    businessOutcome: 'Unified, AI-enabled enterprise transformation',
    schemaRequired: ['ORGANIZATION', 'WEBSITE'],
    ctaKind: 'BOOK_CONSULTATION',
    conversionGoal: 'Book consultation',
  },
  '/about-us': {
    primaryKeyword: 'about Kangqore',
    targetBuyer: 'Enterprise buyer, Investor',
    searchIntent: 'NAVIGATIONAL',
    schemaRequired: ['WEBPAGE', 'BREADCRUMB_LIST'],
    ctaKind: 'CONTACT_SALES',
  },
  '/services': {
    primaryKeyword: 'IT services',
    targetBuyer: 'CXO, CTO, COO',
    searchIntent: 'COMMERCIAL',
    schemaRequired: ['WEBPAGE', 'BREADCRUMB_LIST'],
    ctaKind: 'BOOK_CONSULTATION',
  },
  '/contact': {
    primaryKeyword: 'contact Kangqore',
    targetBuyer: 'Enterprise buyer',
    searchIntent: 'TRANSACTIONAL',
    schemaRequired: ['WEBPAGE', 'CONTACT_POINT'],
    ctaKind: 'CONTACT_SALES',
  },
  '/careers': {
    primaryKeyword: 'Kangqore careers',
    targetBuyer: 'Job seeker',
    searchIntent: 'NAVIGATIONAL',
    schemaRequired: ['WEBPAGE', 'BREADCRUMB_LIST'],
    ctaKind: 'APPLY',
  },
};

/** "/brand-identity" → "Brand Identity". */
function nameFromPath(url: string): string {
  const last = url.split('/').filter(Boolean).pop() ?? 'home';
  return last
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function buildSeedBlueprints(routes: SiteRoute[], services: ServiceIndexEntry[]): BlueprintSeed {
  const problems: string[] = [];
  const unnamed: string[] = [];
  const blueprints: SeedBlueprint[] = [];

  if (!routes.length) problems.push('siteRoutes.json has no routes');
  if (!services.length) problems.push('serviceIndex.json has no services');

  const serviceByUrl = new Map(services.map((s) => [s.url, s]));
  const departmentSlugs = new Set(
    routes.filter((r) => r.type === 'DEPARTMENT').map((r) => r.path.split('/')[2]),
  );
  const seen = new Set<string>();

  const named = (url: string, name: string | undefined): string => {
    if (name) return name;
    unnamed.push(url);
    return nameFromPath(url);
  };

  for (const route of routes) {
    const url = route.path;
    if (seen.has(url)) {
      problems.push(`siteRoutes.json lists ${url} twice`);
      continue;
    }
    seen.add(url);

    let seed: SeedBlueprint;
    if (route.type === 'SERVICE') {
      const entry = serviceByUrl.get(url);
      const slug = url.split('/')[2];
      const department =
        entry?.departmentSlug ?? CANONICAL_SERVICES.find((s) => s.slug === slug)?.departmentSlug;
      if (!entry) problems.push(`${url} has no entry in serviceIndex.json`);
      if (!department || !departmentSlugs.has(department)) {
        problems.push(`${url} belongs to no department page (department "${department ?? 'unknown'}")`);
      }
      seed = {
        url,
        pageName: named(url, entry?.name),
        pageType: 'SERVICE',
        hubSlug: department,
        metaTitle: entry ? entry.title ?? `${entry.name} | Kangqore` : undefined,
        metaDescription: entry?.description || undefined,
      };
    } else if (route.type === 'DEPARTMENT') {
      const slug = url.split('/')[2];
      seed = {
        url,
        pageName: named(url, CANONICAL_DEPARTMENTS.find((d) => d.slug === slug)?.name),
        pageType: 'DEPARTMENT',
      };
    } else if (url.startsWith('/industries/')) {
      seed = {
        url,
        pageName: named(url, INDUSTRY_NAMES[url.split('/')[2]]),
        pageType: 'INDUSTRY',
        hubSlug: INDUSTRIES_HUB_SLUG,
      };
    } else {
      const page = STATIC_PAGES[url];
      seed = { url, pageName: named(url, page?.name), pageType: page?.type ?? 'OTHER' };
    }

    if (PLANNING_BY_URL[url]) seed.planning = PLANNING_BY_URL[url];
    blueprints.push(seed);
  }

  for (const entry of services) {
    if (!seen.has(entry.url)) problems.push(`serviceIndex.json lists ${entry.url}, which siteRoutes.json does not`);
  }

  return { blueprints, problems, unnamed };
}
