const outcome = { create: jest.fn(), upsert: jest.fn() };
const dataSource = { findUnique: jest.fn(), update: jest.fn() };
const ingestionJob = { create: jest.fn(), update: jest.fn() };

jest.mock('../../../lib/prisma', () => ({
  prisma: { kangqoreVisOutcome: outcome, kangqoreVisDataSource: dataSource, kangqoreVisIngestionJob: ingestionJob },
}));

const adapters: { name: string; fetch: jest.Mock }[] = [];
jest.mock('../../core/KangqoreVisRegistry', () => ({ KangqoreVisRegistry: { listAdapters: () => adapters } }));
jest.mock('../DataSourceRegistry', () => ({ DataSourceRegistry: { ensurePersistedRecords: jest.fn() } }));
jest.mock('../../../utils/logger', () => ({ __esModule: true, default: { info: jest.fn(), warn: jest.fn() } }));

import { OutcomeSyncService } from '../OutcomeSyncService';

const day = new Date('2026-12-01T00:00:00.000Z');

beforeEach(() => {
  jest.clearAllMocks();
  adapters.length = 0;
  dataSource.findUnique.mockImplementation(({ where }) => Promise.resolve({ id: `ds-${where.name}` }));
  ingestionJob.create.mockResolvedValue({ id: 'job-1' });
});

describe('OutcomeSyncService.persist', () => {
  it('upserts a record that has a dedupeKey, so a re-sync updates it', async () => {
    await OutcomeSyncService.persist('ds-1', {
      metric: 'CLICKS', value: 6, measuredAt: day, subject: '*', dedupeKey: 'gsc:*:2026-12-01:CLICKS',
    });
    expect(outcome.create).not.toHaveBeenCalled();
    expect(outcome.upsert).toHaveBeenCalledWith({
      where: { dedupeKey: 'gsc:*:2026-12-01:CLICKS' },
      create: { dataSourceId: 'ds-1', blueprintId: null, subject: '*', metric: 'CLICKS', value: 6, measuredAt: day, raw: undefined, dedupeKey: 'gsc:*:2026-12-01:CLICKS' },
      update: { dataSourceId: 'ds-1', blueprintId: null, subject: '*', metric: 'CLICKS', value: 6, measuredAt: day, raw: undefined, capturedAt: expect.any(Date) },
    });
  });

  it('adds a record without a dedupeKey, as before', async () => {
    await OutcomeSyncService.persist('ds-1', { metric: 'SCORE', value: 91, measuredAt: day, blueprintId: 'bp-1' });
    expect(outcome.upsert).not.toHaveBeenCalled();
    expect(outcome.create).toHaveBeenCalledWith({
      data: { dataSourceId: 'ds-1', blueprintId: 'bp-1', subject: null, metric: 'SCORE', value: 91, measuredAt: day, raw: undefined },
    });
  });
});

describe('OutcomeSyncService.syncAll', () => {
  it('persists what a connected adapter returns and skips an unconnected one', async () => {
    adapters.push(
      { name: 'google-search-console', fetch: jest.fn().mockResolvedValue({ status: 'connected', data: [{ metric: 'IMPRESSIONS', value: 3, measuredAt: day, subject: '*', dedupeKey: 'k1' }] }) },
      { name: 'ahrefs', fetch: jest.fn().mockResolvedValue({ status: 'unconnected', reason: 'no key' }) },
    );

    expect(await OutcomeSyncService.syncAll()).toEqual({ adaptersChecked: 2, connected: 1, outcomesSynced: 1 });
    expect(outcome.upsert).toHaveBeenCalledTimes(1);
    expect(dataSource.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'ds-google-search-console' }, data: expect.objectContaining({ status: 'CONNECTED' }) }));
    expect(ingestionJob.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'SKIPPED', error: 'no key' }) }));
  });

  it('records an adapter error on its data source', async () => {
    adapters.push({ name: 'google-search-console', fetch: jest.fn().mockResolvedValue({ status: 'error', error: 'Search Console: denied' }) });

    expect(await OutcomeSyncService.syncAll()).toEqual({ adaptersChecked: 1, connected: 0, outcomesSynced: 0 });
    expect(dataSource.update).toHaveBeenCalledWith({ where: { id: 'ds-google-search-console' }, data: { status: 'ERROR', lastError: 'Search Console: denied' } });
    expect(outcome.upsert).not.toHaveBeenCalled();
  });
});
