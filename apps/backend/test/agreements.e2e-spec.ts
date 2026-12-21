import {
  agreementPageSchema,
  agreementSchema,
  collectionSchema,
  itemSchema,
  problemDetailsSchema,
} from '@gestocolecciones/contracts';
import { PS2 } from '../src/modules/catalog/testing/platform.fixtures.js';
import { Profile } from '../src/modules/profiles/domain/profile.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Auth = { authorization: string };

const ADA_ID = '00000000-0000-7000-8000-000000000001';
const BOB_ID = '00000000-0000-7000-8000-000000000002';
const CAT_ID = '00000000-0000-7000-8000-000000000003';

describe('Acuerdos (e2e)', () => {
  let t: TestApp;
  let ada: Auth;
  let bob: Auth;
  let cat: Auth;
  let adaCollection: string;
  let bobCollection: string;
  let adaItem: string;
  let bobItem: string;

  const api = (
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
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
      attributes: { platform: PS2.id, format: 'physical' },
    });
    return itemSchema.parse(res.json()).id;
  };

  const item = async (headers: Auth, collectionId: string, itemId: string) =>
    itemSchema.parse(
      (await api('GET', `/collections/${collectionId}/items/${itemId}`, headers)).json(),
    );

  const sale = (headers = ada, payload: object = {}) =>
    api('POST', '/me/agreements', headers, {
      kind: 'sale',
      counterpartyHandle: 'bob',
      givenItemIds: [adaItem],
      price: { amountMinor: 4500, currency: 'EUR' },
      delivery: 'shipping',
      shippingCost: { amountMinor: 500, currency: 'EUR' },
      shippingPaidBy: 'counterparty',
      shippingDetails: 'Correos certificado a Valencia',
      terms: 'Con caja y manual; se paga al recibir',
      ...payload,
    });

  const exchange = () =>
    api('POST', '/me/agreements', ada, {
      kind: 'exchange',
      counterpartyHandle: 'bob',
      givenItemIds: [adaItem],
      receivedItemIds: [bobItem],
      delivery: 'in_person',
    });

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
    for (const id of [ADA_ID, BOB_ID, CAT_ID]) {
      const found = (await t.profiles.findByUserIds([id]))[0];
      if (!found) throw new Error('falta el perfil');
      await t.profiles.save(
        Profile.restore({ ...found.toProps(), createdAt: new Date('2026-01-01T00:00:00.000Z') }),
      );
    }
    adaCollection = await createCollection(ada, 'private');
    bobCollection = await createCollection(bob, 'public');
    adaItem = await createItem(ada, adaCollection, 'Ico');
    bobItem = await createItem(bob, bobCollection, 'Okami');
  });

  afterEach(async () => {
    await t.close();
  });

  it('exige sesión', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/v1/me/agreements' });
    expect(res.statusCode).toBe(401);
  });

  it('registra una venta, reserva el ítem y al cumplirse queda vendido', async () => {
    const res = await sale();
    expect(res.statusCode).toBe(201);
    const proposed = agreementSchema.parse(res.json());
    expect(proposed).toMatchObject({
      kind: 'sale',
      status: 'proposed',
      role: 'proposer',
      proposer: { handle: 'ada_retro' },
      counterparty: { handle: 'bob' },
      proposerItems: [{ itemId: adaItem, title: 'Ico' }],
      counterpartyItems: [],
      price: { amountMinor: 4500, currency: 'EUR' },
      pricePaidBy: 'counterparty',
      shippingCost: { amountMinor: 500, currency: 'EUR' },
      actions: ['cancel'],
      version: 1,
    });
    expect((await item(ada, adaCollection, adaItem)).lockedByAgreementId).toBe(proposed.id);

    // Reservado: no se borra, no cambia de estado ni entra en otro acuerdo.
    const removed = await api('DELETE', `/collections/${adaCollection}/items/${adaItem}`, ada);
    expect(problemDetailsSchema.parse(removed.json()).code).toBe('item_locked');
    const status = await api('PATCH', `/collections/${adaCollection}/items/${adaItem}`, ada, {
      status: 'sold',
    });
    expect(status.statusCode).toBe(409);
    const collection = await api('DELETE', `/collections/${adaCollection}`, ada);
    expect(problemDetailsSchema.parse(collection.json()).code).toBe(
      'collection_has_locked_items',
    );
    expect((await sale(ada, { counterpartyHandle: 'cat' })).statusCode).toBe(400);
    const lent = await api('POST', '/me/loans', ada, { itemId: adaItem, borrower: 'Marta' });
    expect(lent.statusCode).toBe(404);

    const seenByBob = agreementSchema.parse(
      (await api('GET', `/me/agreements/${proposed.id}`, bob)).json(),
    );
    expect(seenByBob).toMatchObject({ role: 'counterparty', actions: ['accept', 'reject'] });
    const accepted = await api('POST', `/me/agreements/${proposed.id}/accept`, bob, {
      expectedVersion: 1,
    });
    expect(agreementSchema.parse(accepted.json())).toMatchObject({ status: 'accepted' });

    await api('POST', `/me/agreements/${proposed.id}/confirm`, bob, {});
    const done = await api('POST', `/me/agreements/${proposed.id}/confirm`, ada, {});
    expect(agreementSchema.parse(done.json())).toMatchObject({
      status: 'fulfilled',
      confirmedByMe: true,
      confirmedByThem: true,
    });
    const after = await item(ada, adaCollection, adaItem);
    expect([after.status, after.lockedByAgreementId]).toEqual(['sold', null]);
  });

  it('en un intercambio, el ítem de la otra parte se reserva al aceptar y se libera al cancelar', async () => {
    const proposed = agreementSchema.parse((await exchange()).json());
    expect((await item(bob, bobCollection, bobItem)).lockedByAgreementId).toBeNull();
    await api('POST', `/me/agreements/${proposed.id}/accept`, bob, {});
    expect((await item(bob, bobCollection, bobItem)).lockedByAgreementId).toBe(proposed.id);
    const cancelled = await api('POST', `/me/agreements/${proposed.id}/cancel`, bob, {});
    expect(agreementSchema.parse(cancelled.json()).status).toBe('cancelled');
    expect((await item(bob, bobCollection, bobItem)).lockedByAgreementId).toBeNull();
    expect((await item(ada, adaCollection, adaItem)).lockedByAgreementId).toBeNull();
  });

  it('una versión vista desactualizada da 409', async () => {
    const proposed = agreementSchema.parse((await sale()).json());
    await api('POST', `/me/agreements/${proposed.id}/accept`, bob, {});
    const stale = await api('POST', `/me/agreements/${proposed.id}/cancel`, ada, {
      expectedVersion: 1,
    });
    expect(problemDetailsSchema.parse(stale.json()).code).toBe('agreement_version_conflict');
  });

  it('rechaza campos de más y valida los términos', async () => {
    expect((await sale(ada, { extra: true })).statusCode).toBe(400);
    const noPrice = await sale(ada, { price: undefined });
    expect(noPrice.statusCode).toBe(400);
    const link = await sale(ada, { terms: 'Paga en https://example.com' });
    expect(problemDetailsSchema.parse(link.json()).errors?.[0]?.code).toBe('links_not_allowed');
  });

  it('una tercera persona no ve ni toca el acuerdo (404)', async () => {
    const proposed = agreementSchema.parse((await sale()).json());
    expect((await api('GET', `/me/agreements/${proposed.id}`, cat)).statusCode).toBe(404);
    for (const action of ['accept', 'reject', 'cancel', 'confirm']) {
      const res = await api('POST', `/me/agreements/${proposed.id}/${action}`, cat, {});
      expect(res.statusCode).toBe(404);
    }
    const listed = agreementPageSchema.parse((await api('GET', '/me/agreements', cat)).json());
    expect(listed.items).toEqual([]);
    const forBob = agreementPageSchema.parse(
      (await api('GET', '/me/agreements?status=proposed', bob)).json(),
    );
    expect(forBob.items.map((a) => a.id)).toEqual([proposed.id]);
  });

  it('no deja pedir ítems privados de otra persona', async () => {
    const privateCollection = await createCollection(cat, 'private');
    const catItem = await createItem(cat, privateCollection, 'Rez');
    const res = await api('POST', '/me/agreements', ada, {
      kind: 'sale',
      counterpartyHandle: 'cat',
      givenItemIds: [],
      receivedItemIds: [catItem],
      price: { amountMinor: 1000, currency: 'EUR' },
      delivery: 'in_person',
    });
    expect(res.statusCode).toBe(404);
  });

  it('quien no es la otra parte no acepta (403) y el bloqueo impide proponer', async () => {
    const proposed = agreementSchema.parse((await sale()).json());
    const own = await api('POST', `/me/agreements/${proposed.id}/accept`, ada, {});
    expect(own.statusCode).toBe(403);
    expect((await api('PUT', '/profiles/ada_retro/block', bob)).statusCode).toBe(204);
    const otherItem = await createItem(ada, adaCollection, 'Rez');
    const blocked = await sale(ada, { givenItemIds: [otherItem] });
    expect(blocked.statusCode).toBe(403);
  });
});
