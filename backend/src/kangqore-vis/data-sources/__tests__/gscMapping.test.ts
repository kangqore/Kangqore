import { gscWindow, pagePath, pageRecords, searchTotals, siteRecords, unescapePrivateKey } from '../adapters/gscMapping';

describe('gscWindow', () => {
  it('covers 28 days ending two days ago, in UTC', () => {
    expect(gscWindow(new Date('2026-12-11T01:30:00Z'))).toEqual({ startDate: '2026-11-12', endDate: '2026-12-09' });
  });

  it('crosses month and year boundaries', () => {
    expect(gscWindow(new Date('2027-01-02T23:59:59Z'))).toEqual({ startDate: '2026-12-04', endDate: '2026-12-31' });
  });
});

describe('unescapePrivateKey', () => {
  it('turns the two characters \\n into newlines', () => {
    expect(unescapePrivateKey('-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n')).toBe(
      '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n',
    );
  });

  it('leaves a key that already has real newlines alone', () => {
    expect(unescapePrivateKey('a\nb')).toBe('a\nb');
  });
});

describe('siteRecords', () => {
  it('makes one record per metric per day, keyed so a re-sync updates it', () => {
    const records = siteRecords([{ keys: ['2026-12-01'], impressions: 120, clicks: 6, ctr: 0.05, position: 8.4 }]);
    expect(records).toEqual([
      { metric: 'IMPRESSIONS', value: 120, measuredAt: new Date('2026-12-01T00:00:00.000Z'), subject: '*', dedupeKey: 'gsc:*:2026-12-01:IMPRESSIONS' },
      { metric: 'CLICKS', value: 6, measuredAt: new Date('2026-12-01T00:00:00.000Z'), subject: '*', dedupeKey: 'gsc:*:2026-12-01:CLICKS' },
      { metric: 'CTR', value: 0.05, measuredAt: new Date('2026-12-01T00:00:00.000Z'), subject: '*', dedupeKey: 'gsc:*:2026-12-01:CTR' },
      { metric: 'POSITION', value: 8.4, measuredAt: new Date('2026-12-01T00:00:00.000Z'), subject: '*', dedupeKey: 'gsc:*:2026-12-01:POSITION' },
    ]);
  });

  it('skips missing or non-numeric values and rows without a usable date', () => {
    const records = siteRecords([
      { keys: ['2026-12-01'], impressions: 10, clicks: null, ctr: Number.NaN },
      { keys: ['not-a-date'], impressions: 5 },
      { keys: [], impressions: 5 },
    ]);
    expect(records.map((r) => r.metric)).toEqual(['IMPRESSIONS']);
  });
});

describe('pagePath', () => {
  it('reads paths for a domain property, subdomains included', () => {
    expect(pagePath('https://kangqore.com/services/agentic-ai', 'sc-domain:kangqore.com')).toBe('/services/agentic-ai');
    expect(pagePath('https://www.kangqore.com/careers/', 'sc-domain:kangqore.com')).toBe('/careers');
    expect(pagePath('https://kangqore.com/', 'sc-domain:kangqore.com')).toBe('/');
  });

  it('rejects other hosts, including look-alikes', () => {
    expect(pagePath('https://example.com/careers', 'sc-domain:kangqore.com')).toBeNull();
    expect(pagePath('https://notkangqore.com/careers', 'sc-domain:kangqore.com')).toBeNull();
  });

  it('accepts only URLs under a URL-prefix property', () => {
    expect(pagePath('https://kangqore.com/about-us', 'https://kangqore.com/')).toBe('/about-us');
    expect(pagePath('http://kangqore.com/about-us', 'https://kangqore.com/')).toBeNull();
  });

  it('returns null for a value that is not a URL', () => {
    expect(pagePath('/careers', 'sc-domain:kangqore.com')).toBeNull();
  });
});

describe('pageRecords', () => {
  it('links each page to its blueprint by path and counts the rows it cannot place', () => {
    const { records, skipped } = pageRecords(
      [
        { keys: ['2026-12-01', 'https://kangqore.com/careers'], impressions: 40, clicks: 2 },
        { keys: ['2026-12-01', 'https://kangqore.com/not-a-blueprint'], impressions: 3 },
        { keys: ['2026-12-01', 'https://example.com/x'], impressions: 9 },
      ],
      'sc-domain:kangqore.com',
      new Map([['/careers', 'bp-careers']]),
    );
    expect(skipped).toBe(1);
    expect(records).toEqual([
      expect.objectContaining({ metric: 'IMPRESSIONS', value: 40, subject: '/careers', blueprintId: 'bp-careers', dedupeKey: 'gsc:/careers:2026-12-01:IMPRESSIONS' }),
      expect.objectContaining({ metric: 'CLICKS', value: 2, subject: '/careers', blueprintId: 'bp-careers' }),
      expect.objectContaining({ metric: 'IMPRESSIONS', value: 3, subject: '/not-a-blueprint' }),
    ]);
    expect(records[2]).not.toHaveProperty('blueprintId');
  });
});

describe('searchTotals', () => {
  const day = (d: string) => new Date(`${d}T00:00:00.000Z`);

  it('sums impressions and clicks, and weights position by each day\'s impressions', () => {
    const totals = searchTotals([
      { metric: 'IMPRESSIONS', value: 100, measuredAt: day('2026-12-01') },
      { metric: 'POSITION', value: 10, measuredAt: day('2026-12-01') },
      { metric: 'CLICKS', value: 4, measuredAt: day('2026-12-01') },
      { metric: 'IMPRESSIONS', value: 300, measuredAt: day('2026-12-02') },
      { metric: 'POSITION', value: 2, measuredAt: day('2026-12-02') },
      { metric: 'CLICKS', value: 11, measuredAt: day('2026-12-02') },
    ]);
    // (10 × 100 + 2 × 300) / 400 = 4
    expect(totals).toEqual({ impressions: 400, clicks: 15, position: 4, days: 2 });
  });

  it('has no position without impressions', () => {
    expect(searchTotals([{ metric: 'POSITION', value: 3, measuredAt: day('2026-12-01') }]).position).toBeNull();
    expect(searchTotals([])).toEqual({ impressions: 0, clicks: 0, position: null, days: 0 });
  });
});
