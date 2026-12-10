import { BaseAdapter, type AdapterResult } from '../../core/DataSourceAdapter';
import { prisma } from '../../../lib/prisma';
import type { OutcomeRecord } from '../OutcomeRecord';
import { GSC_SOURCE, gscWindow, pageRecords, siteRecords, unescapePrivateKey, type GscRow } from './gscMapping';

// Google Search Console: impressions, clicks, CTR and average position for the
// whole site and for each page, read with a service account (read-only scope).
// Built inactive: it connects only when all three env vars are set, and the
// outcome-sync cron is registered disabled. Go-live steps: docs/DEFERRED.md.

const SCOPES = ['https://www.googleapis.com/auth/webmasters.readonly'];
/** The API's maximum page size. */
export const GSC_PAGE_SIZE = 25_000;
/** A guard against a paging loop: 40 pages of 25,000 rows is a million rows. */
const MAX_PAGES = 40;

export interface GscConfig {
  email: string;
  key: string;
  siteUrl: string;
}

/** The credentials, or null unless all three are set. */
export function gscConfig(env: NodeJS.ProcessEnv = process.env): GscConfig | null {
  const email = env.GSC_SERVICE_ACCOUNT_EMAIL?.trim();
  const key = env.GSC_PRIVATE_KEY?.trim();
  const siteUrl = env.GSC_SITE_URL?.trim();
  if (!email || !key || !siteUrl) return null;
  return { email, key: unescapePrivateKey(key), siteUrl };
}

type Query = (dimensions: string[], aggregationType: string, startRow: number) => Promise<GscRow[]>;

/** Every row of one query, page by page. */
export async function queryAll(query: Query, dimensions: string[], aggregationType: string): Promise<GscRow[]> {
  const rows: GscRow[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const batch = await query(dimensions, aggregationType, rows.length);
    rows.push(...batch);
    if (batch.length < GSC_PAGE_SIZE) return rows;
  }
  throw new Error(`more than ${MAX_PAGES * GSC_PAGE_SIZE} rows for ${dimensions.join(',')}`);
}

export class GoogleSearchConsoleAdapter extends BaseAdapter<OutcomeRecord[]> {
  readonly name = GSC_SOURCE;
  readonly kind = 'seo' as const;

  async isConnected(): Promise<boolean> {
    return gscConfig() !== null;
  }

  async fetch(): Promise<AdapterResult<OutcomeRecord[]>> {
    const config = gscConfig();
    if (!config) {
      return { status: 'unconnected', reason: 'Set GSC_SERVICE_ACCOUNT_EMAIL, GSC_PRIVATE_KEY and GSC_SITE_URL.' };
    }
    try {
      // Loaded only when connected: nothing of googleapis is loaded while this is off.
      const { searchconsole, auth } = await import('googleapis/build/src/apis/searchconsole');
      const client = searchconsole({
        version: 'v1',
        auth: new auth.JWT({ email: config.email, key: config.key, scopes: SCOPES }),
      });
      const window = gscWindow(new Date());
      const query: Query = async (dimensions, aggregationType, startRow) => {
        const res = await client.searchanalytics.query({
          siteUrl: config.siteUrl,
          requestBody: { ...window, dimensions, aggregationType, type: 'web', rowLimit: GSC_PAGE_SIZE, startRow },
        });
        return (res.data.rows ?? []) as GscRow[];
      };

      const site = await queryAll(query, ['date'], 'byProperty');
      const pages = await queryAll(query, ['date', 'page'], 'byPage');
      const blueprints = await prisma.kangqoreVisPageBlueprint.findMany({ select: { id: true, url: true } });
      const byPath = new Map(blueprints.map((b) => [b.url, b.id]));
      const perPage = pageRecords(pages, config.siteUrl, byPath);

      return { status: 'connected', data: [...siteRecords(site), ...perPage.records] };
    } catch (err) {
      return { status: 'error', error: `Search Console: ${(err as Error).message}` };
    }
  }
}
