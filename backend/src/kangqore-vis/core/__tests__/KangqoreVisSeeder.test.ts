const findMany = jest.fn();
const writes = {
  create: jest.fn(),
  update: jest.fn(),
  upsert: jest.fn(),
  $executeRaw: jest.fn(),
};

jest.mock('../../../lib/prisma', () => ({
  prisma: new Proxy(
    { $executeRaw: writes.$executeRaw },
    {
      get: (target, prop) =>
        prop in target
          ? (target as Record<string | symbol, unknown>)[prop]
          : { findMany, create: writes.create, update: writes.update, upsert: writes.upsert, count: jest.fn() },
    },
  ),
}));

const manifests = { routes: [] as unknown[], services: [] as unknown[] };
jest.mock('../sharedManifests', () => ({
  loadSiteRoutes: () => manifests.routes,
  loadServiceIndex: () => manifests.services,
}));

jest.mock('../../data-sources', () => ({
  registerDataSources: jest.fn(),
  DataSourceRegistry: { ensurePersistedRecords: jest.fn() },
}));

import { KangqoreVisSeeder } from '../KangqoreVisSeeder';

const route = (path: string, type = 'STATIC') => ({ path, type, priority: '0.5', changefreq: 'monthly' });

beforeEach(() => {
  jest.clearAllMocks();
  manifests.routes = [];
  manifests.services = [];
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('KangqoreVisSeeder', () => {
  it('writes nothing when the manifests are missing', async () => {
    const report = await KangqoreVisSeeder.run();
    expect(report.ran).toBe(false);
    expect(report.refused).toEqual(['siteRoutes.json has no routes', 'serviceIndex.json has no services']);
    for (const fn of Object.values(writes)) expect(fn).not.toHaveBeenCalled();
  });

  it('writes nothing when the manifests disagree', async () => {
    manifests.routes = [route('/departments/cognition', 'DEPARTMENT'), route('/services/ghost', 'SERVICE')];
    manifests.services = [{ slug: 'other', url: '/services/other', name: 'Other', department: 'Cognition', departmentSlug: 'cognition', description: '', capabilities: [], faqs: [] }];
    const report = await KangqoreVisSeeder.run();
    expect(report.ran).toBe(false);
    expect(report.refused).toEqual(
      expect.arrayContaining([
        '/services/ghost has no entry in serviceIndex.json',
        'serviceIndex.json lists /services/other, which siteRoutes.json does not',
      ]),
    );
    for (const fn of Object.values(writes)) expect(fn).not.toHaveBeenCalled();
  });

  it('at boot, does nothing when every page already has a blueprint', async () => {
    manifests.routes = [route('/'), route('/about-us')];
    manifests.services = [{ slug: 'x' }];
    findMany.mockResolvedValue([{ url: '/' }, { url: '/about-us' }]);
    expect(await KangqoreVisSeeder.runIfNeeded()).toBeNull();
    for (const fn of Object.values(writes)) expect(fn).not.toHaveBeenCalled();
  });

  it('at boot, reports and skips when the manifests are missing', async () => {
    const report = await KangqoreVisSeeder.runIfNeeded();
    expect(report).toMatchObject({ ran: false, refused: ['site manifests missing'] });
    expect(findMany).not.toHaveBeenCalled();
  });

  it('lists the manifest routes without a blueprint', async () => {
    findMany.mockResolvedValue([{ url: '/' }]);
    expect(await KangqoreVisSeeder.missingRoutes([route('/'), route('/careers')])).toEqual(['/careers']);
  });
});
