import {
  collectionSchema,
  itemSchema,
  setDetailSchema,
  setListSchema,
} from '@gestocolecciones/contracts';
import { PS2 } from '../src/modules/catalog/testing/platform.fixtures.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Auth = { authorization: string };

const ADA_ID = '00000000-0000-7000-8000-000000000001';
const BOB_ID = '00000000-0000-7000-8000-000000000002';

describe('Sets por completar (e2e)', () => {
  let t: TestApp;
  let ada: Auth;
  let bob: Auth;
  let collectionId: string;

  const api = (
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    headers?: Auth,
    payload?: object,
  ) =>
    t.app.inject({
      method,
      url: `/api/v1${url}`,
      ...(headers ? { headers } : {}),
      ...(payload ? { payload } : {}),
    });

  const addItem = async (title: string, status = 'owned') =>
    itemSchema.parse(
      (
        await api('POST', `/collections/${collectionId}/items`, ada, {
          kind: 'game',
          title,
          status,
          attributes: { platform: PS2.id, format: 'physical' },
        })
      ).json(),
    );
  const create = (payload: object = {}, headers = ada) =>
    api('POST', '/me/sets', headers, {
      collectionId,
      name: 'Zelda',
      entries: [{ title: 'Ocarina of Time' }, { title: 'Majora' }, { title: 'Wind Waker' }],
      ...payload,
    });

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, { id: ADA_ID, email: 'ada@example.com' });
    bob = await signInAs(t, { id: BOB_ID, email: 'bob@example.com' });
    collectionId = collectionSchema.parse(
      (await api('POST', '/collections', ada, { typeId: 'videogames', name: 'Retro' })).json(),
    ).id;
  });

  afterEach(async () => {
    await t.close();
  });

  it('exige sesión', async () => {
    expect((await api('GET', '/me/sets')).statusCode).toBe(401);
    expect((await api('POST', '/me/sets')).statusCode).toBe(401);
    expect((await api('GET', '/me/sets/00000000-0000-7000-8000-0000000000aa')).statusCode).toBe(
      401,
    );
  });

  it('crea un set y enseña el progreso con lo que hay en la colección', async () => {
    await addItem('Ocarina of Time');
    await addItem('Majora');
    const created = setDetailSchema.parse((await create()).json());
    expect(created.progress).toEqual({ total: 3, owned: 2, percent: 67 });
    expect(created.entries.map((e) => [e.title, e.owned])).toEqual([
      ['Ocarina of Time', true],
      ['Majora', true],
      ['Wind Waker', false],
    ]);
    const listed = setListSchema.parse((await api('GET', '/me/sets', ada)).json());
    expect(listed.items).toHaveLength(1);
    expect(listed.items[0]?.progress.owned).toBe(2);
  });

  it('el progreso sube al añadir lo que faltaba, y solo cuentan los ítems en propiedad', async () => {
    const created = setDetailSchema.parse((await create()).json());
    await addItem('Wind Waker', 'wishlist');
    expect(
      setDetailSchema.parse((await api('GET', `/me/sets/${created.id}`, ada)).json()).progress
        .owned,
    ).toBe(0);
    await addItem('wind waker!');
    expect(
      setDetailSchema.parse((await api('GET', `/me/sets/${created.id}`, ada)).json()).progress
        .owned,
    ).toBe(1);
  });

  it('sustituye la lista y borra', async () => {
    const created = setDetailSchema.parse((await create()).json());
    const replaced = await api('PUT', `/me/sets/${created.id}`, ada, {
      collectionId,
      name: 'Mario',
      entries: [{ title: 'Odyssey' }],
    });
    expect(setDetailSchema.parse(replaced.json())).toMatchObject({
      name: 'Mario',
      progress: { total: 1 },
    });
    expect((await api('DELETE', `/me/sets/${created.id}`, ada)).statusCode).toBe(204);
    expect((await api('GET', `/me/sets/${created.id}`, ada)).statusCode).toBe(404);
  });

  it('es privado: nadie más ve, cambia o borra mis sets, ni crea en mi colección', async () => {
    const created = setDetailSchema.parse((await create()).json());
    expect((await api('GET', `/me/sets/${created.id}`, bob)).statusCode).toBe(404);
    expect(
      (await api('PUT', `/me/sets/${created.id}`, bob, { collectionId, name: 'x', entries: [] }))
        .statusCode,
    ).toBe(404);
    expect((await api('DELETE', `/me/sets/${created.id}`, bob)).statusCode).toBe(404);
    expect(setListSchema.parse((await api('GET', '/me/sets', bob)).json()).items).toEqual([]);
    expect((await create({}, bob)).statusCode).toBe(404);
  });

  it('rechaza nombres vacíos, enlaces, repetidos y campos de más', async () => {
    expect((await create({ name: ' ' })).statusCode).toBe(400);
    expect((await create({ entries: [{ title: 'http://x.es' }] })).statusCode).toBe(400);
    expect((await create({ entries: [{ title: 'A' }, { title: 'a' }] })).statusCode).toBe(400);
    expect((await create({ extra: 1 })).statusCode).toBe(400);
    expect((await api('GET', '/me/sets/no-uuid', ada)).statusCode).toBe(404);
  });
});
