import {
  collectionSchema,
  itemPageSchema,
  itemSchema,
  problemDetailsSchema,
  reputationSchema,
  tradePageSchema,
  tradeSchema,
} from '@gestocolecciones/contracts';
import { PS2 } from '../src/modules/catalog/testing/platform.fixtures.js';
import { Profile } from '../src/modules/profiles/domain/profile.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Auth = { authorization: string };

const ADA_ID = '00000000-0000-7000-8000-000000000001';
const BOB_ID = '00000000-0000-7000-8000-000000000002';
const CAT_ID = '00000000-0000-7000-8000-000000000003';

describe('Intercambios (e2e)', () => {
  let t: TestApp;
  let ada: Auth;
  let bob: Auth;
  let cat: Auth;
  let adaCollection: string;
  let bobCollection: string;
  let adaItem: string;
  let bobItem: string;

  const api = (
    method: 'GET' | 'POST' | 'PATCH' | 'PUT',
    url: string,
    headers: Auth,
    payload?: object,
  ) => t.app.inject({ method, url: `/api/v1${url}`, headers, ...(payload ? { payload } : {}) });

  const createCollection = async (headers: Auth, visibility: 'public' | 'private') => {
    const res = await api('POST', '/collections', headers, { typeId: 'videogames', name: 'Retro' });
    const collection = collectionSchema.parse(res.json());
    if (visibility === 'public') {
      await api('PATCH', `/collections/${collection.id}`, headers, { visibility });
    }
    return collection.id;
  };

  const createItem = async (headers: Auth, collectionId: string, title: string) => {
    const res = await api('POST', `/collections/${collectionId}/items`, headers, {
      kind: 'game',
      title,
      purchasePrice: { amountMinor: 1999, currency: 'EUR' },
      attributes: { platform: PS2.id, format: 'physical' },
    });
    return itemSchema.parse(res.json()).id;
  };

  const propose = (headers = ada, payload: object = {}) =>
    api('POST', '/me/trades', headers, {
      offeredItemId: adaItem,
      requestedItemId: bobItem,
      targetCollectionId: adaCollection,
      ...payload,
    });

  const proposeOk = async () => tradeSchema.parse((await propose()).json());

  const itemsOf = async (headers: Auth, collectionId: string) =>
    itemPageSchema.parse((await api('GET', `/collections/${collectionId}/items`, headers)).json())
      .items;

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, { id: ADA_ID, email: 'ada@example.com' });
    bob = await signInAs(t, { id: BOB_ID, email: 'bob@example.com' });
    cat = await signInAs(t, { id: CAT_ID, email: 'cat@example.com' });
    for (const [headers, handle] of [
      [ada, 'ada_retro'],
      [bob, 'bob'],
      [cat, 'cat'],
    ] as const) {
      await api('PUT', '/me/profile', headers, {
        handle,
        displayName: null,
        bio: null,
        country: null,
      });
    }
    // Los perfiles de las pruebas son recientes: se envejecen para no chocar con los límites de cuentas nuevas.
    for (const id of [ADA_ID, BOB_ID, CAT_ID]) {
      const found = (await t.profiles.findByUserIds([id]))[0];
      if (!found) throw new Error('falta el perfil');
      await t.profiles.save(
        Profile.restore({ ...found.toProps(), createdAt: new Date('2026-01-01T00:00:00.000Z') }),
      );
    }
    adaCollection = await createCollection(ada, 'private');
    bobCollection = await createCollection(bob, 'public');
    adaItem = await createItem(ada, adaCollection, 'Chrono Trigger');
    bobItem = await createItem(bob, bobCollection, 'Earthbound');
  });

  afterEach(async () => {
    await t.close();
  });

  it('exige sesión', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/v1/me/trades' });
    expect(res.statusCode).toBe(401);
  });

  it('recorre el intercambio completo: propuesta, aceptación, dos confirmaciones y cambio de manos', async () => {
    const proposed = await proposeOk();
    expect(proposed).toMatchObject({
      status: 'proposed',
      role: 'proposer',
      with: { handle: 'bob' },
      offered: { itemId: adaItem, title: 'Chrono Trigger' },
      requested: { itemId: bobItem, title: 'Earthbound' },
      actions: ['cancel'],
      version: 1,
    });

    const seenByBob = tradeSchema.parse(
      (await api('GET', `/me/trades/${proposed.id}`, bob)).json(),
    );
    expect(seenByBob).toMatchObject({ role: 'receiver', with: { handle: 'ada_retro' } });
    expect(seenByBob.actions).toEqual(['accept', 'reject']);

    const accepted = await api('POST', `/me/trades/${proposed.id}/accept`, bob, {
      targetCollectionId: bobCollection,
      expectedVersion: 1,
    });
    expect(accepted.statusCode).toBe(200);
    expect(tradeSchema.parse(accepted.json())).toMatchObject({
      status: 'accepted',
      version: 2,
      actions: ['cancel', 'confirm'],
    });

    const first = await api('POST', `/me/trades/${proposed.id}/confirm`, ada, {});
    expect(tradeSchema.parse(first.json())).toMatchObject({
      status: 'accepted',
      confirmedByMe: true,
      confirmedByThem: false,
    });
    const last = await api('POST', `/me/trades/${proposed.id}/confirm`, bob, {});
    expect(tradeSchema.parse(last.json())).toMatchObject({ status: 'completed', actions: [] });

    // Cada persona recibe una copia limpia del ítem de la otra; los originales pasan a vendidos.
    const adaItems = await itemsOf(ada, adaCollection);
    expect(adaItems.map((i) => [i.title, i.status])).toEqual(
      expect.arrayContaining([
        ['Chrono Trigger', 'sold'],
        ['Earthbound', 'owned'],
      ]),
    );
    expect(adaItems.find((i) => i.title === 'Earthbound')?.purchasePrice).toBeNull();
    const bobItems = await itemsOf(bob, bobCollection);
    expect(bobItems.map((i) => [i.title, i.status])).toEqual(
      expect.arrayContaining([
        ['Earthbound', 'sold'],
        ['Chrono Trigger', 'owned'],
      ]),
    );
  });

  it('lista los intercambios propios y filtra por estado', async () => {
    const proposed = await proposeOk();
    await api('POST', `/me/trades/${proposed.id}/reject`, bob, {});
    const all = tradePageSchema.parse((await api('GET', '/me/trades', bob)).json());
    expect(all.items.map((x) => x.status)).toEqual(['rejected']);
    const open = tradePageSchema.parse(
      (await api('GET', '/me/trades?status=proposed', bob)).json(),
    );
    expect(open.items).toEqual([]);
    expect(tradePageSchema.parse((await api('GET', '/me/trades', cat)).json()).items).toEqual([]);
  });

  it('una persona ajena no ve ni toca el intercambio: 404', async () => {
    const proposed = await proposeOk();
    expect((await api('GET', `/me/trades/${proposed.id}`, cat)).statusCode).toBe(404);
    expect((await api('POST', `/me/trades/${proposed.id}/reject`, cat, {})).statusCode).toBe(404);
    expect((await api('GET', '/me/trades/no-es-un-uuid', cat)).statusCode).toBe(404);
  });

  it('solo quien corresponde hace cada transición: 403; en un estado final: 409', async () => {
    const proposed = await proposeOk();
    const asProposer = await api('POST', `/me/trades/${proposed.id}/accept`, ada, {
      targetCollectionId: adaCollection,
    });
    expect(asProposer.statusCode).toBe(403);
    expect(problemDetailsSchema.parse(asProposer.json()).code).toBe('trade_not_allowed');
    await api('POST', `/me/trades/${proposed.id}/cancel`, ada, {});
    const late = await api('POST', `/me/trades/${proposed.id}/reject`, bob, {});
    expect(late.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(late.json()).code).toBe('trade_invalid_transition');
  });

  it('bloqueo optimista: una versión antigua da 409 y no cambia nada', async () => {
    const proposed = await proposeOk();
    const stale = await api('POST', `/me/trades/${proposed.id}/reject`, bob, {
      expectedVersion: 7,
    });
    expect(stale.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(stale.json()).code).toBe('trade_version_conflict');
    const after = tradeSchema.parse((await api('GET', `/me/trades/${proposed.id}`, bob)).json());
    expect(after.status).toBe('proposed');
  });

  it('no se puede pedir lo privado ni lo oculto: 404', async () => {
    const privateCollection = await createCollection(bob, 'private');
    const secret = await createItem(bob, privateCollection, 'Secreto');
    expect((await propose(ada, { requestedItemId: secret })).statusCode).toBe(404);
    await api('PATCH', `/collections/${bobCollection}/items/${bobItem}`, bob, { hidden: true });
    expect((await propose()).statusCode).toBe(404);
  });

  it('valida el cuerpo: ítems que no son propios, mensaje con enlaces y campos de más', async () => {
    expect((await propose(ada, { offeredItemId: bobItem })).statusCode).toBe(400);
    expect((await propose(ada, { message: 'mira www.ejemplo.com' })).statusCode).toBe(400);
    expect((await propose(ada, { price: 5 })).statusCode).toBe(400);
  });

  it('un bloqueo impide proponer', async () => {
    await api('PUT', '/profiles/ada_retro/block', bob);
    const res = await propose();
    expect(res.statusCode).toBe(403);
    expect(problemDetailsSchema.parse(res.json()).code).toBe('trade_not_allowed');
  });

  it('no admite dos propuestas abiertas entre los mismos ítems', async () => {
    await proposeOk();
    const again = await propose();
    expect(again.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(again.json()).code).toBe('trade_already_open');
  });

  it('tras completarse cada parte valora a la otra una vez y la reputación pública lo refleja', async () => {
    const proposed = await proposeOk();
    await api('POST', `/me/trades/${proposed.id}/accept`, bob, {
      targetCollectionId: bobCollection,
    });
    const early = await api('POST', `/me/trades/${proposed.id}/review`, ada, { rating: 5 });
    expect(early.statusCode).toBe(409);
    await api('POST', `/me/trades/${proposed.id}/confirm`, ada, {});
    await api('POST', `/me/trades/${proposed.id}/confirm`, bob, {});

    const done = tradeSchema.parse((await api('GET', `/me/trades/${proposed.id}`, ada)).json());
    expect(done).toMatchObject({ status: 'completed', canReview: true, review: null });

    const reviewed = await api('POST', `/me/trades/${proposed.id}/review`, ada, {
      rating: 4,
      comment: 'Todo correcto',
    });
    expect(reviewed.statusCode).toBe(201);
    expect(tradeSchema.parse(reviewed.json())).toMatchObject({
      canReview: false,
      review: { rating: 4, comment: 'Todo correcto' },
    });
    const again = await api('POST', `/me/trades/${proposed.id}/review`, ada, { rating: 1 });
    expect(problemDetailsSchema.parse(again.json()).code).toBe('review_already_sent');
    expect(
      (await api('POST', `/me/trades/${proposed.id}/review`, ada, { rating: 9 })).statusCode,
    ).toBe(400);
    expect(
      (await api('POST', `/me/trades/${proposed.id}/review`, cat, { rating: 5 })).statusCode,
    ).toBe(404);

    // La reputación es pública: no hace falta sesión y no expone ids.
    const res = await t.app.inject({ method: 'GET', url: '/api/v1/profiles/bob/reputation' });
    expect(res.statusCode).toBe(200);
    expect(reputationSchema.parse(res.json())).toEqual({
      handle: 'bob',
      level: 'reliable',
      completedTrades: 1,
      reviewCount: 1,
      averageRating: 4,
      memberSince: expect.any(String) as string,
    });
    expect(res.body).not.toContain(BOB_ID);
    const missing = await t.app.inject({ method: 'GET', url: '/api/v1/profiles/nadie/reputation' });
    expect(missing.statusCode).toBe(404);
  });
});
