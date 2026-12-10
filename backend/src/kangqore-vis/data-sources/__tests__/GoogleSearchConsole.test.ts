const query = jest.fn();
const searchconsole = jest.fn(() => ({ searchanalytics: { query } }));
const JWT = jest.fn();

jest.mock('googleapis/build/src/apis/searchconsole', () => ({ searchconsole, auth: { JWT } }));

const findMany = jest.fn();
jest.mock('../../../lib/prisma', () => ({ prisma: { kangqoreVisPageBlueprint: { findMany } } }));

import { GoogleSearchConsoleAdapter, GSC_PAGE_SIZE, gscConfig } from '../adapters/GoogleSearchConsole';

const ENV = {
  GSC_SERVICE_ACCOUNT_EMAIL: 'vis-reader@kangqore.iam.gserviceaccount.com',
  GSC_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n',
  GSC_SITE_URL: 'sc-domain:kangqore.com',
};
const saved = { ...process.env };

function setEnv(values: Partial<typeof ENV>) {
  for (const k of Object.keys(ENV)) delete process.env[k];
  Object.assign(process.env, values);
}

const rows = (n: number, keys: (i: number) => string[]) =>
  Array.from({ length: n }, (_, i) => ({ keys: keys(i), impressions: 1, clicks: 0, ctr: 0, position: 5 }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: new Date('2026-12-11T08:00:00Z'), doNotFake: ['nextTick', 'setImmediate'] });
  setEnv(ENV);
  findMany.mockResolvedValue([{ id: 'bp-careers', url: '/careers' }]);
});

afterEach(() => {
  jest.useRealTimers();
  process.env = { ...saved };
});

describe('gscConfig', () => {
  it('needs all three variables', () => {
    expect(gscConfig({ ...ENV })).toMatchObject({ siteUrl: 'sc-domain:kangqore.com' });
    for (const missing of Object.keys(ENV)) {
      expect(gscConfig({ ...ENV, [missing]: '  ' })).toBeNull();
    }
  });
});

describe('GoogleSearchConsoleAdapter', () => {
  it('is unconnected, and calls nothing, until every variable is set', async () => {
    setEnv({ GSC_SERVICE_ACCOUNT_EMAIL: ENV.GSC_SERVICE_ACCOUNT_EMAIL, GSC_PRIVATE_KEY: ENV.GSC_PRIVATE_KEY });
    const adapter = new GoogleSearchConsoleAdapter();
    expect(await adapter.isConnected()).toBe(false);
    expect(await adapter.fetch()).toEqual({
      status: 'unconnected',
      reason: 'Set GSC_SERVICE_ACCOUNT_EMAIL, GSC_PRIVATE_KEY and GSC_SITE_URL.',
    });
    expect(searchconsole).not.toHaveBeenCalled();
    expect(JWT).not.toHaveBeenCalled();
    expect(query).not.toHaveBeenCalled();
  });

  it('signs in read-only with the unescaped key and asks for site totals, then pages', async () => {
    query.mockResolvedValue({ data: { rows: [] } });
    const result = await new GoogleSearchConsoleAdapter().fetch();

    expect(result).toEqual({ status: 'connected', data: [] });
    expect(JWT).toHaveBeenCalledWith({
      email: ENV.GSC_SERVICE_ACCOUNT_EMAIL,
      key: '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n',
      scopes: ['https://www.googleapis.com/auth/webmasters.readonly'],
    });
    expect(searchconsole).toHaveBeenCalledWith(expect.objectContaining({ version: 'v1' }));
    const window = { startDate: '2026-11-12', endDate: '2026-12-09' };
    expect(query.mock.calls).toEqual([
      [{ siteUrl: 'sc-domain:kangqore.com', requestBody: { ...window, dimensions: ['date'], aggregationType: 'byProperty', type: 'web', rowLimit: GSC_PAGE_SIZE, startRow: 0 } }],
      [{ siteUrl: 'sc-domain:kangqore.com', requestBody: { ...window, dimensions: ['date', 'page'], aggregationType: 'byPage', type: 'web', rowLimit: GSC_PAGE_SIZE, startRow: 0 } }],
    ]);
  });

  it('keeps paging while a page comes back full', async () => {
    query
      .mockResolvedValueOnce({ data: { rows: rows(2, (i) => [`2026-12-0${i + 1}`]) } })
      .mockResolvedValueOnce({ data: { rows: rows(GSC_PAGE_SIZE, () => ['2026-12-01', 'https://kangqore.com/careers']) } })
      .mockResolvedValueOnce({ data: { rows: rows(3, () => ['2026-12-02', 'https://kangqore.com/careers']) } });

    const result = await new GoogleSearchConsoleAdapter().fetch();

    expect(query).toHaveBeenCalledTimes(3);
    expect(query.mock.calls[2][0].requestBody.startRow).toBe(GSC_PAGE_SIZE);
    if (result.status !== 'connected') throw new Error(`expected connected, got ${result.status}`);
    const site = result.data.filter((r) => r.subject === '*');
    const pages = result.data.filter((r) => r.subject === '/careers');
    expect(site).toHaveLength(2 * 4);
    expect(pages).toHaveLength((GSC_PAGE_SIZE + 3) * 4);
    expect(pages.every((r) => r.blueprintId === 'bp-careers')).toBe(true);
  });

  it('reports a failed call as an error result, not a throw', async () => {
    query.mockRejectedValue(new Error('User does not have sufficient permission for site'));
    expect(await new GoogleSearchConsoleAdapter().fetch()).toEqual({
      status: 'error',
      error: 'Search Console: User does not have sufficient permission for site',
    });
  });
});
