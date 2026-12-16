import {
  collectionSchema,
  itemSchema,
  notificationPageSchema,
  problemDetailsSchema,
  wishListSchema,
  wishSchema,
} from '@gestocolecciones/contracts';
import { Profile } from '../src/modules/profiles/domain/profile.js';
import { PS2 } from '../src/modules/catalog/testing/platform.fixtures.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Auth = { authorization: string };

const ADA_ID = '00000000-0000-7000-8000-000000000001';
const BOB_ID = '00000000-0000-7000-8000-000000000002';

describe('Lista de deseos (e2e)', () => {
  let t: TestApp;
  let ada: Auth;
  let bob: Auth;
  let entryId: string;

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

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, { id: ADA_ID, email: 'ada@example.com' });
    bob = await signInAs(t, { id: BOB_ID, email: 'bob@example.com' });
    for (const [headers, handle] of [
      [ada, 'ada_retro'],
      [bob, 'bob'],
    ] as const) {
      await api('PUT', '/me/profile', headers, {
        handle,
        displayName: null,
        bio: null,
        country: null,
      });
    }
    // Los perfiles de las pruebas son recientes: se envejecen para no chocar con los límites.
    for (const id of [ADA_ID, BOB_ID]) {
      const found = (await t.profiles.findByUserIds([id]))[0];
      if (!found) throw new Error('falta el perfil');
      await t.profiles.save(
        Profile.restore({ ...found.toProps(), createdAt: new Date('2026-01-01T00:00:00.000Z') }),
      );
    }
    // Una ficha de catálogo real: el alta asistida de un ítem la crea.
    const collection = collectionSchema.parse(
      (await api('POST', '/collections', bob, { typeId: 'videogames', name: 'Retro' })).json(),
    );
    const item = itemSchema.parse(
      (
        await api('POST', `/collections/${collection.id}/items`, bob, {
          kind: 'game',
          title: 'Shadow of the Colossus',
          metadata: { provider: 'igdb', externalId: '1001' },
          attributes: { platform: PS2.id, format: 'physical' },
        })
      ).json(),
    );
    entryId = item.catalogEntryId ?? '';
    expect(entryId).not.toBe('');
    // Los logros de catalogar avisan: se empieza sin esos avisos.
    await t.settleNotifications();
  });

  afterEach(async () => {
    await t.close();
  });

  const wish = (payload: object = {}, headers = ada) =>
    api('POST', '/me/wishlist', headers, { title: 'Shadow of the Colossus', ...payload });
  const sell = (payload: object = {}) =>
    api('POST', '/me/ads', bob, {
      type: 'sell',
      title: 'Shadow of the Colossus PAL',
      catalogEntryId: entryId,
      price: { amountMinor: 3000, currency: 'EUR' },
      ...payload,
    });
  const notifications = async (headers: Auth) =>
    notificationPageSchema.parse((await api('GET', '/me/notifications', headers)).json());

  it('exige sesión', async () => {
    expect((await api('GET', '/me/wishlist')).statusCode).toBe(401);
    expect((await api('POST', '/me/wishlist')).statusCode).toBe(401);
    expect(
      (await api('DELETE', '/me/wishlist/00000000-0000-7000-8000-0000000000aa')).statusCode,
    ).toBe(401);
  });

  it('añade, lista y quita deseos, y la lista es privada', async () => {
    const created = wishSchema.parse(
      (
        await wish({ catalogEntryId: entryId, maxPrice: { amountMinor: 3500, currency: 'EUR' } })
      ).json(),
    );
    expect(created).toMatchObject({ catalogEntryId: entryId, maxPrice: { amountMinor: 3500 } });
    expect(wishListSchema.parse((await api('GET', '/me/wishlist', ada)).json()).items).toHaveLength(
      1,
    );
    expect(wishListSchema.parse((await api('GET', '/me/wishlist', bob)).json()).items).toEqual([]);
    expect((await api('DELETE', `/me/wishlist/${created.id}`, bob)).statusCode).toBe(404);
    expect((await api('DELETE', `/me/wishlist/${created.id}`, ada)).statusCode).toBe(204);
    expect((await api('DELETE', `/me/wishlist/${created.id}`, ada)).statusCode).toBe(404);
  });

  it('rechaza enlaces, fichas inexistentes y campos de más', async () => {
    const link = await wish({ title: 'mira https://tienda.test' });
    expect(link.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(link.json()).errors).toContainEqual({
      path: 'title',
      code: 'links_not_allowed',
    });
    expect(
      (await wish({ catalogEntryId: '00000000-0000-7000-8000-00000000ffff' })).statusCode,
    ).toBe(400);
    expect((await wish({ extra: 1 })).statusCode).toBe(400);
  });

  it('avisa a quien buscaba la ficha cuando se publica una venta que encaja', async () => {
    await wish({ catalogEntryId: entryId, maxPrice: { amountMinor: 3500, currency: 'EUR' } });
    const ad = await sell();
    expect(ad.statusCode).toBe(201);
    await t.drainOutbox();
    const page = await notifications(ada);
    expect(page.items).toHaveLength(1);
    expect(page.items[0]).toMatchObject({
      type: 'wishlist_match',
      adTitle: 'Shadow of the Colossus PAL',
      actor: { handle: 'bob' },
      itemId: null,
    });
    expect(page.items[0]?.adId).toBe(ad.json<{ id: string }>().id);
    // Quien vende no recibe aviso de su propio anuncio.
    expect((await notifications(bob)).items).toEqual([]);
  });

  it('no avisa si pasa del precio máximo, si es una compra ni si no hay ficha', async () => {
    await wish({ catalogEntryId: entryId, maxPrice: { amountMinor: 2000, currency: 'EUR' } });
    await wish({ title: 'Sin ficha' });
    await sell();
    await sell({ type: 'buy', price: undefined });
    await sell({ catalogEntryId: undefined });
    await t.drainOutbox();
    expect((await notifications(ada)).items).toEqual([]);
  });
});
