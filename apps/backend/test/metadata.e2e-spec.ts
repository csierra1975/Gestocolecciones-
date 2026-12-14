import {
  gameDetailsSchema,
  gameSearchResultSchema,
  problemDetailsSchema,
} from '@gestocolecciones/contracts';
import { SHADOW_OF_THE_COLOSSUS } from '../src/modules/metadata/testing/game.fixtures.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const BASE = '/api/v1/metadata';

describe('Metadatos de juegos (e2e)', () => {
  let t: TestApp;
  let headers: { authorization: string };

  beforeEach(async () => {
    t = await createTestApp();
    headers = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000001',
      email: 'ada@example.com',
    });
  });

  afterEach(async () => {
    await t.close();
  });

  const get = (url: string, auth: object = headers) =>
    t.app.inject({ method: 'GET', url: `${BASE}${url}`, headers: { ...auth } });

  it('exige autenticación', async () => {
    expect((await get('/search?text=colossus', {})).statusCode).toBe(401);
    expect((await get('/games/igdb/1001', {})).statusCode).toBe(401);
  });

  it('busca juegos y dice qué proveedor respondió', async () => {
    const res = await get(
      `/search?text=colossus&platform=${SHADOW_OF_THE_COLOSSUS.platformIds[0] ?? ''}`,
    );

    expect(res.statusCode).toBe(200);
    const body = gameSearchResultSchema.parse(res.json());
    expect(body.provider).toBe('igdb');
    expect(body.items.map((game) => game.externalId)).toEqual([SHADOW_OF_THE_COLOSSUS.externalId]);
    expect(body.items[0]?.sourceUrl).toBe(SHADOW_OF_THE_COLOSSUS.sourceUrl);
  });

  it.each(['text=a', 'text=colossus&limit=50', 'text=colossus&platform=no-uuid', 'text=x&extra=1'])(
    'rechaza parámetros no válidos (%s)',
    async (query) => {
      const res = await get(`/search?${query}`);
      expect(res.statusCode).toBe(400);
    },
  );

  it('si IGDB está caído responde RAWG, y la ficha se pide a RAWG', async () => {
    t.metadata.failing = true;

    const res = await get('/search?text=colossus');
    const details = await get(`/games/rawg/${SHADOW_OF_THE_COLOSSUS.externalId}`);

    expect(res.statusCode).toBe(200);
    expect(gameSearchResultSchema.parse(res.json())).toMatchObject({
      provider: 'rawg',
      items: [{ provider: 'rawg', externalId: SHADOW_OF_THE_COLOSSUS.externalId }],
    });
    expect(details.statusCode).toBe(200);
  });

  it('responde 503 con un código traducible si todos los proveedores están caídos', async () => {
    t.metadata.failing = true;
    t.rawg.failing = true;

    const res = await get('/search?text=colossus');

    expect(res.statusCode).toBe(503);
    expect(problemDetailsSchema.parse(res.json()).code).toBe('external_service_unavailable');
  });

  it('devuelve la ficha completa de un juego', async () => {
    const res = await get(`/games/igdb/${SHADOW_OF_THE_COLOSSUS.externalId}`);

    expect(res.statusCode).toBe(200);
    expect(gameDetailsSchema.parse(res.json())).toMatchObject({
      title: SHADOW_OF_THE_COLOSSUS.title,
      developers: ['Team Ico'],
      releaseDate: '2005-10-18',
    });
  });

  it('da 404 game_not_found si el juego o el proveedor no existen', async () => {
    for (const url of ['/games/igdb/424242', '/games/otro/1001']) {
      const res = await get(url);
      expect(res.statusCode).toBe(404);
      expect(problemDetailsSchema.parse(res.json()).code).toBe('game_not_found');
    }
  });

  it('limita las búsquedas por cliente', async () => {
    for (let i = 0; i < 30; i++) await get('/search?text=colossus');

    const res = await get('/search?text=colossus');

    expect(res.statusCode).toBe(429);
  });
});
