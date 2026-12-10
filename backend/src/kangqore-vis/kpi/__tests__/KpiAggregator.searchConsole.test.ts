const findFirst = jest.fn();
const findMany = jest.fn();

jest.mock('../../../lib/prisma', () => ({ prisma: { kangqoreVisOutcome: { findFirst, findMany } } }));
jest.mock('../../data-sources/DataSourceRegistry', () => ({ DataSourceRegistry: { report: jest.fn() } }));

import { KpiAggregator } from '../KpiAggregator';

const day = (d: string) => new Date(`${d}T00:00:00.000Z`);

beforeEach(() => jest.clearAllMocks());

describe('KpiAggregator.searchConsole', () => {
  it('is unconnected with no credentials and no data', async () => {
    findFirst.mockResolvedValue(null);
    expect(await KpiAggregator.searchConsole(false)).toEqual({ status: 'unconnected', totals: null });
    expect(findMany).not.toHaveBeenCalled();
  });

  it('is empty when connected but nothing has synced yet', async () => {
    findFirst.mockResolvedValue(null);
    expect(await KpiAggregator.searchConsole(true)).toEqual({ status: 'empty', totals: null });
  });

  it('is live, over the 28 days ending at the newest whole-site row', async () => {
    findFirst.mockResolvedValue({ measuredAt: day('2026-12-09') });
    findMany.mockResolvedValue([
      { metric: 'IMPRESSIONS', value: 100, measuredAt: day('2026-12-08') },
      { metric: 'CLICKS', value: 5, measuredAt: day('2026-12-08') },
      { metric: 'POSITION', value: 7.25, measuredAt: day('2026-12-08') },
    ]);

    expect(await KpiAggregator.searchConsole(true)).toEqual({
      status: 'live',
      totals: { impressions: 100, clicks: 5, position: 7.3, days: 1 },
    });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        subject: '*',
        dataSource: { name: 'google-search-console' },
        measuredAt: { gte: day('2026-11-12'), lte: day('2026-12-09') },
      }),
    }));
  });
});
