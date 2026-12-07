jest.mock('../../../lib/prisma', () => ({
  prisma: {
    kangqoreVisPageBlueprint: { findUnique: jest.fn() },
    kangqoreVisCwvSample: { create: jest.fn() },
  },
}));

import { prisma } from '../../../lib/prisma';
import { WebVitalsCollector } from '../WebVitalsCollector';

const db = prisma as unknown as {
  kangqoreVisPageBlueprint: { findUnique: jest.Mock };
  kangqoreVisCwvSample: { create: jest.Mock };
};

const valid = {
  url: '/services/agentic-ai',
  metric: 'LCP',
  value: 1840.5,
  rating: 'good',
  navigationType: 'navigate',
  userAgent: 'Mozilla/5.0',
};

beforeEach(() => {
  jest.clearAllMocks();
  db.kangqoreVisPageBlueprint.findUnique.mockResolvedValue(null);
  db.kangqoreVisCwvSample.create.mockResolvedValue({ id: 's1' });
});

describe('WebVitalsCollector.validate', () => {
  test('accepts a website sample', () => {
    expect(WebVitalsCollector.validate(valid)).toEqual({ ok: true, sample: valid });
  });

  test('accepts a sample without the optional fields', () => {
    const { navigationType, userAgent, ...required } = valid;
    expect(WebVitalsCollector.validate(required)).toEqual({ ok: true, sample: required });
  });

  test.each([
    ['not-an-object', null],
    ['not-an-object', []],
    ['not-an-object', 'LCP'],
    ['url', { ...valid, url: 'https://kangqore.com/services/agentic-ai' }],
    ['url', { ...valid, url: `/${'a'.repeat(2048)}` }],
    ['url', { ...valid, url: undefined }],
    ['non-website-path', { ...valid, url: '/kangqore-view/admin/systems/vis' }],
    ['non-website-path', { ...valid, url: '/admin/kangqore-vis' }],
    ['non-website-path', { ...valid, url: '/auth/callback' }],
    ['metric', { ...valid, metric: 'FID' }],
    ['metric', { ...valid, metric: undefined }],
    ['value', { ...valid, value: Number.NaN }],
    ['value', { ...valid, value: Number.POSITIVE_INFINITY }],
    ['value', { ...valid, value: -1 }],
    ['value', { ...valid, value: '1840' }],
    ['rating', { ...valid, rating: 'great' }],
    ['rating', { ...valid, rating: undefined }],
    ['navigationType', { ...valid, navigationType: 'n'.repeat(33) }],
    ['userAgent', { ...valid, userAgent: 'u'.repeat(1025) }],
    ['userAgent', { ...valid, userAgent: 42 }],
  ])('rejects (%s)', (reason, payload) => {
    expect(WebVitalsCollector.validate(payload)).toEqual({ ok: false, reason });
  });
});

describe('WebVitalsCollector.record', () => {
  test('stores a website sample and links it to its blueprint', async () => {
    db.kangqoreVisPageBlueprint.findUnique.mockResolvedValue({ id: 'bp-agentic' });
    await expect(WebVitalsCollector.record(valid)).resolves.toBe(true);
    expect(db.kangqoreVisPageBlueprint.findUnique).toHaveBeenCalledWith({
      where: { url: '/services/agentic-ai' },
      select: { id: true },
    });
    expect(db.kangqoreVisCwvSample.create).toHaveBeenCalledWith({
      data: { blueprintId: 'bp-agentic', ...valid },
    });
  });

  test('touches nothing for an OS page', async () => {
    await expect(WebVitalsCollector.record({ ...valid, url: '/kangqore-view/admin' })).resolves.toBe(false);
    expect(db.kangqoreVisPageBlueprint.findUnique).not.toHaveBeenCalled();
    expect(db.kangqoreVisCwvSample.create).not.toHaveBeenCalled();
  });

  test('reports a failed write as not stored', async () => {
    db.kangqoreVisCwvSample.create.mockRejectedValue(new Error('db down'));
    await expect(WebVitalsCollector.record(valid)).resolves.toBe(false);
  });
});
