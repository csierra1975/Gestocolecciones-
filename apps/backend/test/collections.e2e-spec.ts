import {
  collectionListSchema,
  collectionSchema,
  problemDetailsSchema,
} from '@gestocolecciones/contracts';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const BASE = '/api/v1/collections';

describe('Colecciones (e2e)', () => {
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

  const create = (
    headers: { authorization: string },
    payload: object = { typeId: 'videogames', name: 'Retro' },
  ) => t.app.inject({ method: 'POST', url: BASE, headers, payload });

  it('exige autenticación', async () => {
    const res = await t.app.inject({ method: 'GET', url: BASE });
    expect(res.statusCode).toBe(401);
  });

  it('crea una colección en euros por defecto con Location y ETag', async () => {
    const res = await create(ada, { typeId: 'videogames', name: ' Retro ', description: 'PAL' });
    expect(res.statusCode).toBe(201);
    const body = collectionSchema.parse(res.json());
    expect(body).toMatchObject({ name: 'Retro', description: 'PAL', currency: 'EUR', version: 1 });
    expect(res.headers['location']).toBe(`${BASE}/${body.id}`);
    expect(res.headers['etag']).toBe('W/"1"');
    expect(res.json()).not.toHaveProperty('ownerId');
  });

  it('valida la entrada: tipo, moneda y propiedades desconocidas', async () => {
    const unknownType = await create(ada, { typeId: 'movies', name: 'Pelis' });
    expect(unknownType.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(unknownType.json()).errors).toEqual([
      { path: 'typeId', code: 'unknown_collection_type' },
    ]);
    const badCurrency = await create(ada, { typeId: 'videogames', name: 'X', currency: 'ABC' });
    expect(problemDetailsSchema.parse(badCurrency.json()).errors?.[0]).toMatchObject({
      path: 'currency',
      code: 'invalid_currency',
    });
    const ownerInBody = await create(ada, {
      typeId: 'videogames',
      name: 'X',
      ownerId: '00000000-0000-7000-8000-000000000002',
    });
    expect(ownerInBody.statusCode).toBe(400);
  });

  it('lista, edita con If-Match y borra', async () => {
    const { id } = collectionSchema.parse((await create(ada)).json());
    const url = `${BASE}/${id}`;

    const list = await t.app.inject({ method: 'GET', url: BASE, headers: ada });
    expect(collectionListSchema.parse(list.json()).items.map((c) => c.id)).toEqual([id]);

    const edited = await t.app.inject({
      method: 'PATCH',
      url,
      headers: { ...ada, 'if-match': 'W/"1"' },
      payload: { name: 'Retro PAL', currency: 'USD' },
    });
    expect(edited.statusCode).toBe(200);
    expect(collectionSchema.parse(edited.json())).toMatchObject({
      name: 'Retro PAL',
      currency: 'USD',
      version: 2,
    });
    expect(edited.headers['etag']).toBe('W/"2"');

    const stale = await t.app.inject({
      method: 'PATCH',
      url,
      headers: { ...ada, 'if-match': 'W/"1"' },
      payload: { name: 'Tarde' },
    });
    expect(stale.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(stale.json()).code).toBe('collection_version_conflict');

    const typeChange = await t.app.inject({
      method: 'PATCH',
      url,
      headers: ada,
      payload: { typeId: 'books' },
    });
    expect(typeChange.statusCode).toBe(400);

    const deleted = await t.app.inject({ method: 'DELETE', url, headers: ada });
    expect(deleted.statusCode).toBe(204);
    const gone = await t.app.inject({ method: 'GET', url, headers: ada });
    expect(gone.statusCode).toBe(404);
  });

  it('aislamiento: otro usuario no puede leer, editar ni borrar mi colección', async () => {
    const { id } = collectionSchema.parse((await create(ada)).json());
    const url = `${BASE}/${id}`;
    const attempts = [
      t.app.inject({ method: 'GET', url, headers: bob }),
      t.app.inject({ method: 'PATCH', url, headers: bob, payload: { name: 'Mía' } }),
      t.app.inject({ method: 'DELETE', url, headers: bob }),
    ];
    for (const res of await Promise.all(attempts)) {
      expect(res.statusCode).toBe(404);
      expect(problemDetailsSchema.parse(res.json()).code).toBe('collection_not_found');
    }
    const bobList = await t.app.inject({ method: 'GET', url: BASE, headers: bob });
    expect(collectionListSchema.parse(bobList.json()).items).toEqual([]);
    const still = await t.app.inject({ method: 'GET', url, headers: ada });
    expect(collectionSchema.parse(still.json()).name).toBe('Retro');
  });

  it('un id mal formado responde 404, no 400 ni 500', async () => {
    const res = await t.app.inject({ method: 'GET', url: `${BASE}/not-a-uuid`, headers: ada });
    expect(res.statusCode).toBe(404);
    expect(problemDetailsSchema.parse(res.json()).code).toBe('collection_not_found');
  });
});
