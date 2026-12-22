import {
  catalogEntrySchema,
  collectionSchema,
  collectionTypeSchema,
  itemSchema,
  workDetailsSchema,
  workSearchResultSchema,
  problemDetailsSchema,
} from '@gestocolecciones/contracts';
import { AMELIE, BLADE_RUNNER } from '../src/modules/metadata/testing/movie.fixtures.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

/** Segundo tipo de colección (issue #65): películas con TMDB, sin llamar nunca a TMDB. */
describe('Colecciones de películas (e2e)', () => {
  let t: TestApp;
  let ada: { authorization: string };
  let bob: { authorization: string };

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000001',
      email: 'ada@example.com',
    });
    bob = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000002',
      email: 'bob@example.com',
    });
  });

  afterEach(async () => {
    await t.close();
  });

  const get = (url: string, headers: object = ada) =>
    t.app.inject({ method: 'GET', url: `/api/v1${url}`, headers: { ...headers } });

  const moviesCollection = async (headers = ada) => {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/v1/collections',
      headers,
      payload: { typeId: 'movies', name: 'Videoteca' },
    });
    expect(res.statusCode).toBe(201);
    return `/api/v1/collections/${collectionSchema.parse(res.json()).id}/items`;
  };

  const bladeRunner = {
    kind: 'movie',
    title: 'Blade Runner',
    attributes: { format: 'bluray', region: 'bluray_b', packaging: 'steelbook', discCount: 2 },
    condition: { grade: 'very_good', components: [{ component: 'slipcover', grade: 'good' }] },
    metadata: { provider: 'tmdb', externalId: BLADE_RUNNER.externalId },
  };

  it('expone el tipo Películas con su clase y sus campos', async () => {
    const res = await get('/collection-types/movies');

    expect(res.statusCode).toBe(200);
    const type = collectionTypeSchema.parse(res.json());
    expect(type.kinds.map((kind) => kind.kind)).toEqual(['movie']);
    expect(type.kinds[0]?.fields.map((field) => field.key)).toContain('format');
  });

  it('busca películas en TMDB y trae su ficha, con autenticación', async () => {
    expect((await get('/metadata/types/movies/search?text=blade', {})).statusCode).toBe(401);

    const search = await get('/metadata/types/movies/search?text=blade%20runner&filter=year:1982');
    const details = await get(`/metadata/types/movies/works/tmdb/${BLADE_RUNNER.externalId}`);

    expect(search.statusCode).toBe(200);
    expect(workSearchResultSchema.parse(search.json())).toEqual({
      provider: 'tmdb',
      source: 'provider',
      items: [expect.objectContaining({ externalId: '78', sourceUrl: BLADE_RUNNER.sourceUrl })],
    });
    expect(workDetailsSchema.parse(details.json())).toMatchObject({
      releaseYear: 1982,
      facts: { directors: ['Ridley Scott'], runtimeMinutes: 117 },
    });
  });

  it.each([
    'text=a',
    'text=dune&filter=year:1500',
    'text=dune&filter=year:abc',
    'text=dune&filter=author:x',
    'text=dune&filter=1982',
    'text=dune&skipCatalog=si',
    'text=dune&extra=1',
  ])('rechaza parámetros no válidos (%s)', async (query) => {
    expect((await get(`/metadata/types/movies/search?${query}`)).statusCode).toBe(400);
  });

  it.each(['videogames', 'boardgames'])(
    'el tipo %s no usa el buscador común: 404',
    async (typeId) => {
      for (const path of ['search?text=dune', 'works/tmdb/78']) {
        const res = await get(`/metadata/types/${typeId}/${path}`);
        expect(res.statusCode).toBe(404);
        expect(problemDetailsSchema.parse(res.json()).code).toBe('metadata.type_unsupported');
      }
    },
  );

  it('da de alta una película enlazada con su ficha y la muestra con dirección y reparto', async () => {
    const itemsUrl = await moviesCollection();

    const res = await t.app.inject({
      method: 'POST',
      url: itemsUrl,
      headers: ada,
      payload: bladeRunner,
    });

    expect(res.statusCode).toBe(201);
    const item = itemSchema.parse(res.json());
    expect(item).toMatchObject({ kind: 'movie', source: 'tmdb', platformId: null });
    const entry = catalogEntrySchema.parse(
      (await get(`/catalog/entries/${item.catalogEntryId ?? ''}`)).json(),
    );
    expect(entry).toMatchObject({
      kind: 'movie',
      title: 'Blade Runner',
      runtimeMinutes: 117,
      directors: ['Ridley Scott'],
      cast: BLADE_RUNNER.facts['cast'],
      facts: { directors: ['Ridley Scott'], runtimeMinutes: 117 },
      sources: [{ provider: 'tmdb', url: BLADE_RUNNER.sourceUrl }],
    });
  });

  it('busca primero en el catálogo compartido: lo que ya tiene alguien no gasta cuota', async () => {
    await t.app.inject({
      method: 'POST',
      url: await moviesCollection(),
      headers: ada,
      payload: bladeRunner,
    });
    const callsAfterAdding = t.movies.calls.length;

    const search = await get('/metadata/types/movies/search?text=Blade%20Runner', bob);
    const details = await get(`/metadata/types/movies/works/tmdb/${BLADE_RUNNER.externalId}`, bob);
    const forced = await get(
      '/metadata/types/movies/search?text=Blade%20Runner&skipCatalog=true',
      bob,
    );

    expect(workSearchResultSchema.parse(search.json())).toMatchObject({
      provider: 'tmdb',
      source: 'catalog',
      items: [{ externalId: BLADE_RUNNER.externalId }],
    });
    expect(details.statusCode).toBe(200);
    expect(workSearchResultSchema.parse(forced.json()).source).toBe('provider');
    expect(t.movies.calls.slice(callsAfterAdding)).toEqual(['search:movies|blade runner|*|10']);
  });

  it('no mezcla tipos: una película no se enlaza en una colección de juegos', async () => {
    const created = await t.app.inject({
      method: 'POST',
      url: '/api/v1/collections',
      headers: ada,
      payload: { typeId: 'videogames', name: 'Retro' },
    });
    const gamesUrl = `/api/v1/collections/${collectionSchema.parse(created.json()).id}/items`;

    const res = await t.app.inject({
      method: 'POST',
      url: gamesUrl,
      headers: ada,
      payload: {
        kind: 'game',
        title: 'Amélie',
        attributes: { platform: '01940000-0000-7000-8000-000000000202', format: 'physical' },
        metadata: { provider: 'tmdb', externalId: AMELIE.externalId },
      },
    });

    expect(res.statusCode).toBe(404);
    expect(await t.catalogEntries.findByExternalRef('tmdb', AMELIE.externalId)).toBeNull();
  });

  it('valida los campos de la película contra el tipo', async () => {
    const res = await t.app.inject({
      method: 'POST',
      url: await moviesCollection(),
      headers: ada,
      payload: { kind: 'movie', title: 'X', attributes: { format: 'betamax' } },
    });

    expect(res.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(res.json()).errors?.[0]?.path).toBe('attributes.format');
  });

  it('si TMDB está caído responde 503 y el alta manual sigue funcionando', async () => {
    t.movies.failing = true;
    const itemsUrl = await moviesCollection();

    const search = await get('/metadata/types/movies/search?text=blade%20runner');
    const manual = await t.app.inject({
      method: 'POST',
      url: itemsUrl,
      headers: ada,
      payload: { kind: 'movie', title: 'Blade Runner', attributes: { format: 'vhs' } },
    });

    expect(search.statusCode).toBe(503);
    expect(manual.statusCode).toBe(201);
  });
});
