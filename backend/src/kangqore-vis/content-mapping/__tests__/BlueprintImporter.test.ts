const findMany = jest.fn();
const create = jest.fn();
const update = jest.fn();

jest.mock('../../../lib/prisma', () => ({
  prisma: { kangqoreVisPageBlueprint: { findMany, create, update } },
}));

import { BlueprintImporter } from '../BlueprintImporter';
import type { SeedBlueprint } from '../data/seedBlueprints';

const hubIds = new Map([['cognition', 'hub-cognition']]);

const service: SeedBlueprint = {
  url: '/services/agentic-ai',
  pageName: 'Agentic AI Services',
  pageType: 'SERVICE',
  hubSlug: 'cognition',
  metaTitle: 'Agentic AI | Kangqore',
  metaDescription: 'Agents that act.',
};

const home: SeedBlueprint = {
  url: '/',
  pageName: 'Home',
  pageType: 'HOME',
  planning: { primaryKeyword: 'enterprise digital transformation', ctaKind: 'BOOK_CONSULTATION' },
};

beforeEach(() => {
  jest.clearAllMocks();
  create.mockResolvedValue({});
  update.mockResolvedValue({});
});

describe('BlueprintImporter.importBlueprints', () => {
  it('creates missing pages in REVIEW, with their planning and hub', async () => {
    findMany.mockResolvedValue([]);
    const counts = await BlueprintImporter.importBlueprints([service, home], hubIds);

    expect(counts).toEqual({ created: 2, updated: 0, unchanged: 0 });
    expect(create).toHaveBeenCalledWith({
      data: {
        url: '/services/agentic-ai',
        pageName: 'Agentic AI Services',
        pageType: 'SERVICE',
        parentHubId: 'hub-cognition',
        metaTitle: 'Agentic AI | Kangqore',
        metaDescription: 'Agents that act.',
        status: 'REVIEW',
        source: 'site-routes',
      },
    });
    expect(create.mock.calls[1][0].data).toMatchObject({
      url: '/',
      primaryKeyword: 'enterprise digital transformation',
      ctaKind: 'BOOK_CONSULTATION',
      status: 'REVIEW',
    });
  });

  it('writes nothing when the mirrored fields already match', async () => {
    findMany.mockResolvedValue([
      { id: 'b1', url: service.url, pageName: service.pageName, pageType: 'SERVICE', parentHubId: 'hub-cognition', metaTitle: service.metaTitle, metaDescription: service.metaDescription },
      { id: 'b2', url: '/', pageName: 'Home', pageType: 'HOME', parentHubId: null, metaTitle: 'Edited by a person', metaDescription: null },
    ]);
    const counts = await BlueprintImporter.importBlueprints([service, home], hubIds);

    expect(counts).toEqual({ created: 0, updated: 0, unchanged: 2 });
    expect(create).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('updates only the mirrored fields that changed, never status or planning', async () => {
    findMany.mockResolvedValue([
      { id: 'b1', url: service.url, pageName: 'Old name', pageType: 'SERVICE', parentHubId: 'hub-cognition', metaTitle: 'Old title', metaDescription: service.metaDescription },
    ]);
    const counts = await BlueprintImporter.importBlueprints([service], hubIds);

    expect(counts).toEqual({ created: 0, updated: 1, unchanged: 0 });
    expect(update).toHaveBeenCalledWith({
      where: { id: 'b1' },
      data: { pageName: 'Agentic AI Services', metaTitle: 'Agentic AI | Kangqore' },
    });
  });

  it('leaves a non-service page\'s meta and hub alone, whatever they are', async () => {
    findMany.mockResolvedValue([
      { id: 'b2', url: '/', pageName: 'Home', pageType: 'HOME', parentHubId: 'hub-picked-by-an-editor', metaTitle: 'Edited', metaDescription: 'Edited' },
    ]);
    await BlueprintImporter.importBlueprints([home], hubIds);
    expect(update).not.toHaveBeenCalled();
  });
});
