import { CatalogEntry } from '../../../catalog/index.js';
import { CatalogLocalMovies } from './catalog-local-movies.js';

const entry = (overrides: Partial<Parameters<typeof CatalogEntry.restore>[0]> = {}) =>
  CatalogEntry.restore({
    id: 'e1',
    typeId: 'movies',
    kind: 'movie',
    title: 'Blade Runner',
    data: {
      summary: 'Replicantes.',
      releaseDate: '1982-06-25',
      runtimeMinutes: 117,
      genres: ['Ciencia ficción'],
      directors: ['Ridley Scott'],
      cast: ['Harrison Ford'],
      originalTitle: null,
      coverUrl: 'https://image.tmdb.org/t/p/w342/p.jpg',
    },
    externalRefs: [
      { provider: 'tmdb', externalId: '78', url: 'https://www.themoviedb.org/movie/78' },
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
  return { movies: new CatalogLocalMovies(search, find), search };
}

describe('CatalogLocalMovies', () => {
  it('busca fichas de películas y las da como candidatos citando a TMDB', async () => {
    const { movies, search } = local([entry()]);

    const found = await movies.search('blade runner', null, 5);

    expect(search.execute).toHaveBeenCalledWith({
      typeId: 'movies',
      title: 'blade runner',
      limit: 5,
    });
    expect(found).toEqual([
      {
        provider: 'tmdb',
        externalId: '78',
        title: 'Blade Runner',
        originalTitle: null,
        releaseYear: 1982,
        posterUrl: 'https://image.tmdb.org/t/p/w342/p.jpg',
        sourceUrl: 'https://www.themoviedb.org/movie/78',
      },
    ]);
  });

  it('filtra por año y descarta las fichas sin página del proveedor', async () => {
    const noUrl = entry({
      id: 'e2',
      externalRefs: [{ provider: 'tmdb', externalId: '79', url: null }],
    });
    const { movies } = local([entry(), noUrl]);

    expect(await movies.search('blade runner', 2017, 5)).toEqual([]);
    expect((await movies.search('blade runner', 1982, 5)).map((m) => m.externalId)).toEqual(['78']);
  });

  it('da la ficha completa y lee con defectos los datos que no encajan', async () => {
    const { movies } = local([entry({ data: { runtimeMinutes: 'mucho', genres: 'x' } })]);

    const details = await movies.details('tmdb', '78');

    expect(details).toMatchObject({
      runtimeMinutes: null,
      genres: [],
      directors: [],
      summary: null,
    });
  });

  it('no da como película una ficha de otro tipo', async () => {
    const { movies } = local([entry({ typeId: 'videogames' })]);

    expect(await movies.details('tmdb', '78')).toBeNull();
  });
});
