import { CatalogEntry } from '../../../catalog/index.js';
import { CatalogLocalGames } from './catalog-local-games.js';

const PS2 = '01940000-0000-7000-8000-000000000202';

const entry = (overrides: Partial<Parameters<typeof CatalogEntry.restore>[0]> = {}) =>
  CatalogEntry.restore({
    id: 'e1',
    typeId: 'videogames',
    kind: 'game',
    title: 'Shadow of the Colossus',
    data: {
      summary: 'Colosos.',
      releaseDate: '2005-10-18',
      genres: ['Aventura'],
      developers: ['Team Ico'],
      publishers: [],
      coverUrl: 'https://images.igdb.com/c.jpg',
      platformIds: [PS2],
    },
    externalRefs: [
      { provider: 'rawg', externalId: '55', url: 'https://rawg.io/games/sotc' },
      { provider: 'igdb', externalId: '1972', url: 'https://www.igdb.com/games/sotc' },
    ],
    fetchedAt: null,
    ...overrides,
  });

function local(entries: CatalogEntry[]) {
  const search = { execute: vi.fn(() => Promise.resolve(entries)) };
  const find = {
    execute: ({ provider, externalId }: { provider: string; externalId: string }) =>
      Promise.resolve(
        entries.find((e) => e.referenceFor(provider)?.externalId === externalId) ?? null,
      ),
  };
  return { games: new CatalogLocalGames(search, find), search };
}

describe('CatalogLocalGames', () => {
  it('convierte las fichas en candidatos citando a IGDB si tiene referencia suya', async () => {
    const { games, search } = local([entry()]);

    const found = await games.search('shadow of the colossus', PS2, 5);

    expect(search.execute).toHaveBeenCalledWith({
      typeId: 'videogames',
      title: 'shadow of the colossus',
      limit: 5,
    });
    expect(found).toEqual([
      {
        provider: 'igdb',
        externalId: '1972',
        title: 'Shadow of the Colossus',
        releaseYear: 2005,
        platformIds: [PS2],
        coverUrl: 'https://images.igdb.com/c.jpg',
        sourceUrl: 'https://www.igdb.com/games/sotc',
        // Ficha guardada antes de las etiquetas: sus géneros hacen de etiquetas.
        tags: ['Aventura'],
        tagsComplete: false,
      },
    ]);
  });

  it('respeta la plataforma pedida y descarta fichas sin página del proveedor', async () => {
    const noUrl = entry({
      id: 'e2',
      externalRefs: [{ provider: 'igdb', externalId: '9', url: null }],
    });
    const { games } = local([entry(), noUrl]);

    expect(await games.search('x', 'otra-plataforma', 5)).toEqual([]);
    expect((await games.search('x', null, 5)).map((g) => g.externalId)).toEqual(['1972']);
  });

  it('devuelve la ficha completa de un proveedor y lee con defectos los datos incompletos', async () => {
    const { games } = local([
      entry(),
      entry({
        id: 'e3',
        data: { genres: 'no-lista' },
        externalRefs: [{ provider: 'igdb', externalId: '7', url: 'https://www.igdb.com/games/x' }],
      }),
    ]);

    expect(await games.details('rawg', '55')).toMatchObject({
      provider: 'rawg',
      sourceUrl: 'https://rawg.io/games/sotc',
      developers: ['Team Ico'],
    });
    expect(await games.details('igdb', '7')).toMatchObject({
      summary: null,
      releaseYear: null,
      genres: [],
      platformIds: [],
    });
    expect(await games.details('igdb', 'nada')).toBeNull();
  });

  it('usa las etiquetas guardadas en la ficha si las tiene', async () => {
    const tagged = entry({
      data: { genres: ['Adventure'], tags: ['Adventure', 'Open world'], platformIds: [PS2] },
    });
    const { games } = local([tagged]);

    expect((await games.search('x', null, 5))[0]).toMatchObject({
      tags: ['Adventure', 'Open world'],
      tagsComplete: true,
    });
  });

  it('ignora fichas de otros tipos de colección', async () => {
    const { games } = local([entry({ typeId: 'books' })]);
    expect(await games.details('igdb', '1972')).toBeNull();
  });
});
