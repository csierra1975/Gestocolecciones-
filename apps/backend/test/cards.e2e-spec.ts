import {
  catalogEntrySchema,
  collectionSchema,
  itemMarketValueSchema,
  itemPageSchema,
  itemSchema,
  problemDetailsSchema,
  setDetailSchema,
  workDetailsSchema,
  workSearchResultSchema,
} from '@gestocolecciones/contracts';
import { BOLT_2X2, BOLT_STAR } from '../src/modules/metadata/testing/card.fixtures.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const encoded = encodeURIComponent;

/** Colecciones de cartas (ADR 085) con el proveedor simulado: nunca se llama a Scryfall. */
describe('Colecciones de cartas (e2e)', () => {
  let t: TestApp;
  let ada: { authorization: string };
  let bob: { authorization: string };
  let collectionId: string;

  const send = (
    method: 'GET' | 'POST',
    url: string,
    { payload, headers = ada }: { payload?: object; headers?: { authorization: string } } = {},
  ) =>
    t.app.inject({
      method,
      url: `/api/v1${url}`,
      headers,
      ...(payload ? { payload } : {}),
    });

  const addCard = (externalId: string | null, extra: object = {}) =>
    send('POST', `/collections/${collectionId}/items`, {
      payload: {
        kind: 'card',
        title: 'Relámpago',
        attributes: { language: 'es', finish: 'foil' },
        ...(externalId ? { metadata: { provider: 'scryfall', externalId } } : {}),
        ...extra,
      },
    });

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
      payload: { typeId: 'magic_cards', name: 'Rojas' },
    });
    collectionId = collectionSchema.parse(created.json()).id;
  });

  afterEach(async () => {
    await t.close();
  });

  it('tener una carta no esconde las demás del mismo nombre', async () => {
    expect((await addCard(BOLT_2X2.externalId)).statusCode).toBe(201);

    const res = await send(
      'GET',
      `/metadata/types/magic_cards/search?text=${encoded('relámpago')}`,
    );

    const found = workSearchResultSchema.parse(res.json());
    expect(found.source).toBe('provider');
    expect(found.items.map((item) => item.subtitle)).toEqual([
      'Double Masters 2022 · 117',
      'Secret Lair Drop · 1410★',
    ]);
    // Sin límite en la petición vale el del tipo.
    expect(t.cards.calls.at(-1)).toBe('search:magic_cards|relámpago|*|40');
  });

  it('admite los símbolos de los números de coleccionista, y nada más', async () => {
    const path = (id: string) => `/metadata/types/magic_cards/works/scryfall/${encoded(id)}`;

    const star = await send('GET', path(BOLT_STAR.externalId));

    expect(workDetailsSchema.parse(star.json()).externalId).toBe(BOLT_STAR.externalId);
    for (const id of ['../x', 'a b', '.', '..', 'a?b']) {
      expect([400, 404]).toContain((await send('GET', path(id))).statusCode);
    }
    expect(t.cards.calls).toEqual([`details:${BOLT_STAR.externalId}`]);
  });

  it('da de alta la carta con su ficha, su escala de estado y su gradación', async () => {
    const res = await addCard(BOLT_STAR.externalId, {
      condition: {
        grade: 'near_mint',
        defects: [{ defect: 'edge_wear' }],
        professionalGrading: { company: 'PSA', grade: '9' },
      },
    });

    expect(res.statusCode).toBe(201);
    const item = itemSchema.parse(res.json());
    expect(item).toMatchObject({ source: 'scryfall', condition: { grade: 'near_mint' } });
    const entry = await send('GET', `/catalog/entries/${item.catalogEntryId ?? ''}`);
    expect(catalogEntrySchema.parse(entry.json()).facts).toMatchObject({
      setName: 'Secret Lair Drop',
      collectorNumber: '1410★',
      colors: ['R'],
    });
  });

  it('rechaza una nota de otra escala, en las cartas y en los demás tipos', async () => {
    const card = await addCard(null, { condition: { grade: 'like_new' } });
    const movies = await send('POST', '/collections', {
      payload: { typeId: 'movies', name: 'Cine' },
    });
    const movie = await send(
      'POST',
      `/collections/${collectionSchema.parse(movies.json()).id}/items`,
      {
        payload: {
          kind: 'movie',
          title: 'X',
          attributes: { format: 'dvd' },
          condition: { grade: 'near_mint' },
        },
      },
    );

    for (const res of [card, movie]) {
      expect(res.statusCode).toBe(400);
      expect(problemDetailsSchema.parse(res.json()).errors).toEqual([
        { path: 'condition.grade', code: 'invalid_value' },
      ]);
    }
  });

  it('agrupa por expansión y dice de cuál es cada carta; nadie más la ve', async () => {
    await addCard(BOLT_2X2.externalId);
    await addCard(BOLT_STAR.externalId);
    await addCard(null);

    const url = `/collections/${collectionId}/items?group=setName`;
    const page = itemPageSchema.parse((await send('GET', url)).json());

    expect(page.groups).toEqual([
      { key: 'Double Masters 2022', count: 1 },
      { key: 'Secret Lair Drop', count: 1 },
      { key: 'none', count: 1 },
    ]);
    expect(page.items.map((item) => item.work?.subtitle ?? null)).toEqual([
      'Double Masters 2022 · 117',
      'Secret Lair Drop · 1410★',
      null,
    ]);
    expect((await send('GET', url, { headers: bob })).statusCode).toBe(404);
  });

  it('en un set, solo cuenta la carta exacta', async () => {
    const owned = itemSchema.parse((await addCard(BOLT_2X2.externalId)).json());

    const res = await send('POST', '/me/sets', {
      payload: {
        collectionId,
        name: 'Rayos',
        entries: [
          { title: 'Relámpago', catalogEntryId: owned.catalogEntryId },
          {
            title: 'Relámpago Secret Lair',
            catalogEntryId: '01940000-0000-7000-8000-00000000eeee',
          },
          { title: 'Relámpago Double Masters 2022 117' },
          { title: 'Relámpago Secret Lair Drop 1410' },
        ],
      },
    });

    expect(res.statusCode).toBe(201);
    expect(setDetailSchema.parse(res.json()).entries.map((entry) => entry.owned)).toEqual([
      true,
      false,
      true,
      false,
    ]);
  });

  it('no estima su valor de mercado', async () => {
    const item = itemSchema.parse((await addCard(BOLT_2X2.externalId)).json());
    const res = await send('GET', `/collections/${collectionId}/items/${item.id}/market-value`);
    expect(itemMarketValueSchema.parse(res.json())).toMatchObject({
      catalogued: false,
      estimate: null,
    });
  });
});
