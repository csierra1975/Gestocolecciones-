import { CatalogEntry } from '../../../catalog/index.js';
import {
  createAttributesValidator,
  createTypeRegistry,
  ReadWorkFacts,
} from '../../../type-system/index.js';
import { WorkQuery, type WorkFilters } from '../../domain/work-query.js';
import { CatalogLocalWorks } from './catalog-local-works.js';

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

const readFacts = new ReadWorkFacts(createTypeRegistry(), createAttributesValidator());

function query(filters: WorkFilters = {}): WorkQuery {
  const result = WorkQuery.create({ typeId: 'movies', text: 'blade runner', filters, limit: 5 });
  if (!result.ok) throw new Error('consulta no válida');
  return result.value;
}

function local(entries: CatalogEntry[]) {
  const search = { execute: vi.fn(() => Promise.resolve(entries)) };
  const find = {
    execute: ({ provider, externalId }: { provider: string; externalId: string }) =>
      Promise.resolve(
        entries.find((e) => e.referenceFor(provider)?.externalId === externalId) ?? null,
      ),
  };
  const byIdentifier = {
    execute: ({ typeId, scheme, value }: { typeId: string; scheme: string; value: string }) =>
      Promise.resolve(
        entries.filter(
          (e) =>
            e.typeId === typeId &&
            e.identifiers.some((i) => i.scheme === scheme && i.value === value),
        ),
      ),
  };
  return { works: new CatalogLocalWorks(search, find, byIdentifier, readFacts), search };
}

describe('CatalogLocalWorks', () => {
  it('busca fichas de películas y las da como candidatos citando a TMDB', async () => {
    const { works, search } = local([entry()]);

    const found = await works.search(query());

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
        releaseYear: 1982,
        coverUrl: 'https://image.tmdb.org/t/p/w342/p.jpg',
        sourceUrl: 'https://www.themoviedb.org/movie/78',
        facts: {
          runtimeMinutes: 117,
          genres: ['Ciencia ficción'],
          directors: ['Ridley Scott'],
          cast: ['Harrison Ford'],
        },
      },
    ]);
  });

  it('filtra por año y descarta las fichas sin página del proveedor', async () => {
    const noUrl = entry({
      id: 'e2',
      externalRefs: [{ provider: 'tmdb', externalId: '79', url: null }],
    });
    const { works } = local([entry(), noUrl]);

    expect(await works.search(query({ year: 2017 }))).toEqual([]);
    expect((await works.search(query({ year: 1982 }))).map((m) => m.externalId)).toEqual(['78']);
  });

  it('da la ficha completa y lee con defectos los datos que no encajan', async () => {
    const { works } = local([entry({ data: { runtimeMinutes: 'mucho', genres: 'x' } })]);

    const details = await works.details('movies', 'tmdb', '78');

    expect(details).toMatchObject({ title: 'Blade Runner', summary: null, facts: {} });
    expect(details?.facts).toEqual({});
  });

  it('encuentra un libro por su ISBN, con el año aunque no se sepa la fecha', async () => {
    const book = entry({
      typeId: 'books',
      kind: 'book',
      title: 'La sombra del viento',
      data: { isbn13: '9788408163435', releaseYear: 2016, releaseDate: null },
      externalRefs: [
        { provider: 'openlibrary', externalId: 'OL1M', url: 'https://openlibrary.org/books/OL1M' },
      ],
    });
    const { works } = local([entry(), book]);

    const found = await works.findByIdentifier(
      'books',
      { scheme: 'isbn13', value: '9788408163435' },
      5,
    );

    expect(found).toEqual([
      expect.objectContaining({
        provider: 'openlibrary',
        externalId: 'OL1M',
        releaseYear: 2016,
        facts: { isbn13: '9788408163435', releaseYear: 2016 },
      }),
    ]);
  });

  it('no da como película una ficha de otro tipo', async () => {
    const { works } = local([entry({ typeId: 'videogames' })]);

    expect(await works.details('movies', 'tmdb', '78')).toBeNull();
  });
});
