import {
  catalogEntrySchema,
  collectionSchema,
  itemSchema,
  problemDetailsSchema,
} from '@gestocolecciones/contracts';
import { PS2, SWITCH } from '../src/modules/catalog/testing/platform.fixtures.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

describe('Ítems con alta manual (e2e)', () => {
  let t: TestApp;
  let ada: { authorization: string };
  let bob: { authorization: string };
  let itemsUrl: string;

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
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/v1/collections',
      headers: ada,
      payload: { typeId: 'videogames', name: 'Retro' },
    });
    itemsUrl = `/api/v1/collections/${collectionSchema.parse(res.json()).id}/items`;
  });

  afterEach(async () => {
    await t.close();
  });

  const game = {
    kind: 'game',
    title: 'Final Fantasy X',
    purchasePrice: { amountMinor: 2995, currency: 'EUR' },
    purchasePlace: 'Rastro',
    condition: {
      grade: 'very_good',
      components: [
        { component: 'box', grade: 'good' },
        { component: 'manual', grade: 'missing' },
      ],
      defects: [{ defect: 'sun_fade', component: 'box' }],
    },
    attributes: { platform: PS2.id, format: 'physical', region: 'pal' },
  };

  const create = (headers = ada, payload: object = game) =>
    t.app.inject({ method: 'POST', url: itemsUrl, headers, payload });

  it('da de alta un juego con precio en céntimos y estado detallado', async () => {
    const res = await create();
    expect(res.statusCode).toBe(201);
    const item = itemSchema.parse(res.json());
    expect(item).toMatchObject({
      kind: 'game',
      title: 'Final Fantasy X',
      status: 'owned',
      quantity: 1,
      source: 'manual',
      platformId: PS2.id,
      catalogEntryId: null,
      purchasePrice: { amountMinor: 2995, currency: 'EUR' },
      condition: { grade: 'very_good' },
      version: 1,
    });
    expect(res.headers['location']).toBe(`${itemsUrl}/${item.id}`);
    expect(res.headers['etag']).toBe('W/"1"');
    expect(res.json()).not.toHaveProperty('ownerId');
  });

  it('alta asistida: enlaza el ítem con una ficha compartida del catálogo', async () => {
    const assisted = {
      ...game,
      title: 'Shadow of the Colossus',
      metadata: { provider: 'igdb', externalId: '1001' },
    };

    const first = itemSchema.parse((await create(ada, assisted)).json());
    const second = itemSchema.parse((await create(ada, assisted)).json());

    expect(first.source).toBe('igdb');
    expect(first.catalogEntryId).not.toBeNull();
    expect(second.catalogEntryId).toBe(first.catalogEntryId);
    const entry = await t.catalogEntries.findById(first.catalogEntryId ?? '');
    expect(entry?.referenceFor('igdb')?.url).toBe(
      'https://metadata.example.com/games/shadow-of-the-colossus',
    );
    expect(entry?.data).toMatchObject({ developers: ['Team Ico'], releaseDate: '2005-10-18' });

    const shown = await t.app.inject({
      method: 'GET',
      url: `/api/v1/catalog/entries/${first.catalogEntryId ?? ''}`,
      headers: ada,
    });
    expect(shown.statusCode).toBe(200);
    expect(catalogEntrySchema.parse(shown.json())).toMatchObject({
      title: 'Shadow of the Colossus',
      developers: ['Team Ico'],
      releaseDate: '2005-10-18',
      sources: [
        { provider: 'igdb', url: 'https://metadata.example.com/games/shadow-of-the-colossus' },
      ],
    });
  });

  it('ficha del catálogo: 404 si no existe y 401 sin sesión', async () => {
    const url = '/api/v1/catalog/entries/01940000-0000-7000-8000-00000000efff';
    const missing = await t.app.inject({ method: 'GET', url, headers: ada });
    const malformed = await t.app.inject({
      method: 'GET',
      url: '/api/v1/catalog/entries/x',
      headers: ada,
    });
    const anonymous = await t.app.inject({ method: 'GET', url });

    expect(missing.json<{ code: string }>().code).toBe('catalog_entry_not_found');
    expect([missing.statusCode, malformed.statusCode, anonymous.statusCode]).toEqual([
      404, 404, 401,
    ]);
  });

  it('alta asistida: 404 si el juego no existe y 503 si el proveedor está caído', async () => {
    const missing = await create(ada, {
      ...game,
      metadata: { provider: 'igdb', externalId: '424242' },
    });
    t.metadata.failing = true;
    const down = await create(ada, { ...game, metadata: { provider: 'igdb', externalId: '1001' } });

    expect([missing.statusCode, missing.json<{ code: string }>().code]).toEqual([
      404,
      'game_not_found',
    ]);
    expect(down.statusCode).toBe(503);
  });

  it('valida los campos específicos contra el tipo y la plataforma contra el catálogo', async () => {
    const res = await create(ada, {
      kind: 'game',
      title: 'X',
      purchasePrice: { amountMinor: 1, currency: 'EUR' },
      attributes: { platform: '01940000-0000-7000-8000-0000000fffff', format: 'physical' },
    });
    expect(res.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(res.json()).errors).toEqual([
      { path: 'attributes.platform', code: 'unknown_platform' },
    ]);
    const unknownField = await create(ada, { ...game, attributes: { ...game.attributes, x: 1 } });
    expect(problemDetailsSchema.parse(unknownField.json()).errors).toEqual([
      { path: 'attributes.x', code: 'unknown_field' },
    ]);
  });

  it('edita con If-Match y merge patch, y borra', async () => {
    const { id } = itemSchema.parse((await create()).json());
    const url = `${itemsUrl}/${id}`;
    const edited = await t.app.inject({
      method: 'PATCH',
      url,
      headers: { ...ada, 'if-match': 'W/"1"' },
      payload: {
        quantity: 2,
        purchasePrice: null,
        attributes: { platform: SWITCH.id, region: null },
      },
    });
    expect(edited.statusCode).toBe(200);
    expect(itemSchema.parse(edited.json())).toMatchObject({
      quantity: 2,
      purchasePrice: null,
      platformId: SWITCH.id,
      attributes: { platform: SWITCH.id, format: 'physical' },
      version: 2,
    });
    const stale = await t.app.inject({
      method: 'PATCH',
      url,
      headers: { ...ada, 'if-match': 'W/"1"' },
      payload: { quantity: 3 },
    });
    expect(stale.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(stale.json()).code).toBe('item_version_conflict');
    const kindChange = await t.app.inject({
      method: 'PATCH',
      url,
      headers: ada,
      payload: { kind: 'hardware' },
    });
    expect(kindChange.statusCode).toBe(400);
    expect((await t.app.inject({ method: 'DELETE', url, headers: ada })).statusCode).toBe(204);
    expect((await t.app.inject({ method: 'GET', url, headers: ada })).statusCode).toBe(404);
  });

  it('aislamiento: otro usuario no puede leer, añadir, editar ni borrar', async () => {
    const { id } = itemSchema.parse((await create()).json());
    const url = `${itemsUrl}/${id}`;
    const attempts = await Promise.all([
      create(bob),
      t.app.inject({ method: 'GET', url, headers: bob }),
      t.app.inject({ method: 'PATCH', url, headers: bob, payload: { title: 'Mío' } }),
      t.app.inject({ method: 'DELETE', url, headers: bob }),
    ]);
    expect(attempts.map((res) => res.statusCode)).toEqual([404, 404, 404, 404]);
    expect(t.items.all()).toHaveLength(1);
    const still = await t.app.inject({ method: 'GET', url, headers: ada });
    expect(itemSchema.parse(still.json()).title).toBe('Final Fantasy X');
  });
});
