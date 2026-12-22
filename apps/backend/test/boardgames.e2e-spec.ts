import {
  collectionSchema,
  itemPageSchema,
  itemSchema,
  problemDetailsSchema,
} from '@gestocolecciones/contracts';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

/** Colecciones de juegos de mesa (ADR 087): solo alta manual, sin ficha ni proveedor. */
describe('Colecciones de juegos de mesa (e2e)', () => {
  let t: TestApp;
  let ada: { authorization: string };
  let bob: { authorization: string };
  let itemsUrl: string;

  const send = (
    method: 'GET' | 'POST',
    url: string,
    { payload, headers = ada }: { payload?: object; headers?: { authorization: string } } = {},
  ) => t.app.inject({ method, url: `/api/v1${url}`, headers, ...(payload ? { payload } : {}) });

  const catan = {
    kind: 'boardgame',
    title: 'Catan',
    description: 'Regalo de cumpleaños',
    purchasePrice: { amountMinor: 3995, currency: 'EUR' },
    attributes: {
      minPlayers: 3,
      maxPlayers: 4,
      playingTime: 75,
      minAge: 10,
      publisher: 'Devir',
      languages: ['es'],
      ownedExpansions: ['Navegantes'],
    },
    condition: { grade: 'very_good', components: [{ component: 'box', grade: 'good' }] },
  };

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
    const created = await send('POST', '/collections', {
      payload: { typeId: 'boardgames', name: 'Ludoteca' },
    });
    itemsUrl = `/collections/${collectionSchema.parse(created.json()).id}/items`;
  });

  afterEach(async () => {
    await t.close();
  });

  it('da de alta un juego a mano con sus datos, estado, precio y notas', async () => {
    const res = await send('POST', itemsUrl, { payload: catan });

    expect(res.statusCode).toBe(201);
    expect(itemSchema.parse(res.json())).toMatchObject({
      ...catan,
      source: 'manual',
      catalogEntryId: null,
    });
  });

  it('basta con el título', async () => {
    const res = await send('POST', itemsUrl, {
      payload: { kind: 'boardgame', title: 'Azul', attributes: {} },
    });
    expect(res.statusCode).toBe(201);
  });

  it.each([{ minPlayers: 0 }, { playingTime: 1.5 }, { minAge: 120 }, { directors: ['x'] }])(
    'rechaza datos no válidos (%j)',
    async (attributes) => {
      const res = await send('POST', itemsUrl, { payload: { ...catan, attributes } });
      expect(res.statusCode).toBe(400);
    },
  );

  it('no se puede enlazar con una ficha de un proveedor', async () => {
    const res = await send('POST', itemsUrl, {
      payload: { ...catan, metadata: { provider: 'tmdb', externalId: '78' } },
    });
    expect(problemDetailsSchema.parse(res.json()).code).toBe('metadata.type_unsupported');
  });

  it('nadie más puede ver ni añadir juegos', async () => {
    const created = itemSchema.parse((await send('POST', itemsUrl, { payload: catan })).json());

    expect(itemPageSchema.parse((await send('GET', itemsUrl)).json()).items).toHaveLength(1);
    for (const url of [itemsUrl, `${itemsUrl}/${created.id}`]) {
      expect((await send('GET', url, { headers: bob })).statusCode).toBe(404);
    }
    expect((await send('POST', itemsUrl, { payload: catan, headers: bob })).statusCode).toBe(404);
  });
});
