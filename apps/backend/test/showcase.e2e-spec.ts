import {
  collectionSchema,
  itemSchema,
  problemDetailsSchema,
  publicCollectionListSchema,
  publicCollectionSchema,
  publicItemPageSchema,
  publicItemSchema,
} from '@gestocolecciones/contracts';
import { PS2 } from '../src/modules/catalog/testing/platform.fixtures.js';
import { SHOWCASE_OPERATIONS } from '../src/modules/showcase/index.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

/**
 * Privacidad de las vistas públicas (ADR 035): recorre todos los endpoints públicos de
 * colecciones e ítems y comprueba que ningún dato privado sale, que lo privado y lo oculto
 * responden 404 y que lo de enlace no aparece en el perfil.
 */
describe('Vistas públicas y privacidad (e2e)', () => {
  const ADA_ID = '00000000-0000-7000-8000-000000000001';
  // Valores privados que no pueden aparecer en ninguna respuesta pública.
  const SECRETS = {
    email: 'ada@example.com',
    ownerId: ADA_ID,
    purchasePlace: 'Tienda-Secreta-del-Rastro',
    acquiredAt: '2023-04-05',
    serialCode: 'SLES-SECRETO-01',
    privateNote: 'Nota-que-nadie-debe-ver',
    hiddenTitle: 'Juego-Oculto-Secreto',
    priceMinor: '987654',
    customMoneyMinor: '123456',
  };

  let t: TestApp;
  let ada: { authorization: string };
  let bob: { authorization: string };
  let collectionId: string;
  let visibleId: string;
  let hiddenId: string;
  /** Rutas públicas (plantillas OpenAPI) que el test ha recorrido. */
  const visited = new Set<string>();

  beforeAll(async () => {
    t = await createTestApp();
    ada = await signInAs(t, { id: ADA_ID, email: SECRETS.email });
    bob = await signInAs(t, { id: '00000000-0000-7000-8000-000000000002', email: 'b@example.com' });
    await t.app.inject({
      method: 'PUT',
      url: '/api/v1/me/profile',
      headers: ada,
      payload: { handle: 'ada_retro', displayName: 'Ada', bio: null, country: null },
    });

    const created = await t.app.inject({
      method: 'POST',
      url: '/api/v1/collections',
      headers: ada,
      payload: { typeId: 'videogames', name: 'Retro PAL' },
    });
    collectionId = collectionSchema.parse(created.json()).id;
    const fields = await t.app.inject({
      method: 'PUT',
      url: `/api/v1/collections/${collectionId}/custom-fields`,
      headers: ada,
      payload: {
        fields: [
          { label: 'Horas', dataType: 'number' },
          { label: 'Valor actual', dataType: 'money' },
          { label: 'Nota privada', dataType: 'text', public: false },
        ],
      },
    });
    const [hours, value, note] = collectionSchema.parse(fields.json()).customFields;
    expect([hours?.public, value?.public, note?.public]).toEqual([true, false, false]);

    const add = async (payload: object) => {
      const res = await t.app.inject({
        method: 'POST',
        url: `/api/v1/collections/${collectionId}/items`,
        headers: ada,
        payload,
      });
      expect(res.statusCode).toBe(201);
      return itemSchema.parse(res.json()).id;
    };
    visibleId = await add({
      kind: 'game',
      title: 'Final Fantasy X',
      acquiredAt: SECRETS.acquiredAt,
      purchasePrice: { amountMinor: Number(SECRETS.priceMinor), currency: 'EUR' },
      purchasePlace: SECRETS.purchasePlace,
      attributes: {
        platform: PS2.id,
        format: 'physical',
        region: 'pal',
        serialCode: SECRETS.serialCode,
      },
      customValues: {
        [hours?.key ?? '']: 40,
        [value?.key ?? '']: { amountMinor: Number(SECRETS.customMoneyMinor), currency: 'EUR' },
        [note?.key ?? '']: SECRETS.privateNote,
      },
    });
    hiddenId = await add({
      kind: 'game',
      title: SECRETS.hiddenTitle,
      hidden: true,
      attributes: { platform: PS2.id, format: 'digital' },
    });
  });

  afterAll(async () => {
    await t.close();
  });

  const urls = () => ({
    profileCollections: '/api/v1/profiles/ada_retro/collections',
    collection: `/api/v1/public/collections/${collectionId}`,
    items: `/api/v1/public/collections/${collectionId}/items`,
    item: `/api/v1/public/collections/${collectionId}/items/${visibleId}`,
    hiddenItem: `/api/v1/public/collections/${collectionId}/items/${hiddenId}`,
  });

  const TEMPLATES: Record<keyof ReturnType<typeof urls>, string> = {
    profileCollections: '/profiles/{handle}/collections',
    collection: '/public/collections/{collectionId}',
    items: '/public/collections/{collectionId}/items',
    item: '/public/collections/{collectionId}/items/{itemId}',
    hiddenItem: '/public/collections/{collectionId}/items/{itemId}',
  };

  /** GET sin cuenta (o con la de otra persona), comprobando que no sale nada privado. */
  const get = async (
    route: keyof ReturnType<typeof urls>,
    headers: Record<string, string> = {},
  ) => {
    visited.add(TEMPLATES[route]);
    const res = await t.app.inject({ method: 'GET', url: urls()[route], headers });
    for (const secret of Object.values(SECRETS)) expect(res.body).not.toContain(secret);
    for (const key of ['purchasePrice', 'purchasePlace', 'acquiredAt', 'ownerId', 'email']) {
      expect(res.body).not.toContain(`"${key}"`);
    }
    return res;
  };

  const setVisibility = async (visibility: string) => {
    const res = await t.app.inject({
      method: 'PATCH',
      url: `/api/v1/collections/${collectionId}`,
      headers: ada,
      payload: { visibility },
    });
    expect(res.statusCode).toBe(200);
    return collectionSchema.parse(res.json());
  };

  it('una colección privada no se ve en ningún endpoint público: 404', async () => {
    for (const route of ['collection', 'items', 'item'] as const) {
      const res = await get(route);
      expect(res.statusCode).toBe(404);
      expect(problemDetailsSchema.parse(res.json()).code).toBe('collection_not_found');
    }
    // Ni siquiera con la cuenta de otra persona.
    expect((await get('collection', bob)).statusCode).toBe(404);
    const list = await get('profileCollections');
    expect(publicCollectionListSchema.parse(list.json())).toEqual({
      items: [],
      totals: { collections: 0, items: 0 },
    });
  });

  it('con enlace se ve, sin datos privados, pero no sale en el perfil', async () => {
    const edited = await setVisibility('unlisted');
    expect([edited.visibility, edited.publishedAt]).toEqual(['unlisted', null]);

    const collection = publicCollectionSchema.parse((await get('collection')).json());
    expect(collection).toMatchObject({
      id: collectionId,
      name: 'Retro PAL',
      visibility: 'unlisted',
      itemCount: 1,
      owner: { handle: 'ada_retro', displayName: 'Ada' },
    });
    expect(collection.customFields.map((f) => f.label)).toEqual(['Horas']);

    const page = publicItemPageSchema.parse((await get('items')).json());
    expect(page.items.map((i) => i.id)).toEqual([visibleId]);

    const item = publicItemSchema.parse((await get('item')).json());
    expect(item.attributes).toEqual({ platform: PS2.id, format: 'physical', region: 'pal' });
    expect(Object.values(item.customValues)).toEqual([40]);

    const hidden = await get('hiddenItem');
    expect(hidden.statusCode).toBe(404);
    expect(problemDetailsSchema.parse(hidden.json()).code).toBe('item_not_found');

    const list = publicCollectionListSchema.parse((await get('profileCollections')).json());
    expect(list.items).toEqual([]);
  });

  it('pública sale en el perfil con sus contadores', async () => {
    const edited = await setVisibility('public');
    expect(edited.publishedAt).not.toBeNull();
    const list = publicCollectionListSchema.parse((await get('profileCollections')).json());
    expect(list.totals).toEqual({ collections: 1, items: 1 });
    expect(list.items[0]).toMatchObject({ id: collectionId, itemCount: 1 });
    expect(publicCollectionSchema.parse((await get('collection')).json()).visibility).toBe(
      'public',
    );
    expect((await get('items')).statusCode).toBe(200);
    expect((await get('item')).statusCode).toBe(200);
  });

  it('quien comparte sin perfil público aparece como null', async () => {
    const created = await t.app.inject({
      method: 'POST',
      url: '/api/v1/collections',
      headers: bob,
      payload: { typeId: 'videogames', name: 'De Bob' },
    });
    const id = collectionSchema.parse(created.json()).id;
    await t.app.inject({
      method: 'PATCH',
      url: `/api/v1/collections/${id}`,
      headers: bob,
      payload: { visibility: 'unlisted' },
    });
    const res = await t.app.inject({ method: 'GET', url: `/api/v1/public/collections/${id}` });
    expect(publicCollectionSchema.parse(res.json())).toMatchObject({ owner: null, itemCount: 0 });
  });

  it('al cambiar el enlace secreto, el anterior y el id dejan de dar acceso', async () => {
    const as = (who: { authorization: string }, method: 'POST' | 'PATCH', url: string, body = {}) =>
      t.app.inject({ method, url: `/api/v1/collections${url}`, headers: who, payload: body });
    const created = await as(bob, 'POST', '', { typeId: 'videogames', name: 'Con enlace' });
    const id = collectionSchema.parse(created.json()).id;
    const added = await as(bob, 'POST', `/${id}/items`, {
      kind: 'game',
      title: 'Ico',
      attributes: { platform: PS2.id, format: 'physical' },
    });
    const itemId = itemSchema.parse(added.json()).id;
    await as(bob, 'PATCH', `/${id}`, { visibility: 'unlisted' });
    const statuses = (ref: string) =>
      Promise.all(
        [
          `/public/collections/${ref}`,
          `/public/collections/${ref}/items`,
          `/public/collections/${ref}/items/${itemId}`,
          `/share/c/${ref}`,
          `/share/c/${ref}/card.png`,
          `/share/c/${ref}/i/${itemId}`,
        ].map(
          async (url) => (await t.app.inject({ method: 'GET', url: `/api/v1${url}` })).statusCode,
        ),
      );
    expect(new Set(await statuses(id))).toEqual(new Set([200]));

    // Otra persona no puede cambiarlo.
    expect((await as(ada, 'POST', `/${id}/share-link`)).statusCode).toBe(404);
    const renewed = await as(bob, 'POST', `/${id}/share-link`);
    expect(renewed.statusCode).toBe(200);
    const { shareId } = collectionSchema.parse(renewed.json());
    expect(new Set(await statuses(id))).toEqual(new Set([404]));
    expect(new Set(await statuses(shareId))).toEqual(new Set([200]));

    // Las respuestas llevan el identificador del enlace, nunca el id de la colección.
    for (const url of ['', '/items', `/items/${itemId}`]) {
      const res = await t.app.inject({
        method: 'GET',
        url: `/api/v1/public/collections/${shareId}${url}`,
      });
      expect(res.body).toContain(shareId);
      expect(res.body).not.toContain(id);
    }

    await as(bob, 'PATCH', `/${id}`, { visibility: 'public' });
    expect((await as(bob, 'POST', `/${id}/share-link`)).statusCode).toBe(409);
  });

  it('valida la consulta y los ids; un perfil inexistente da 404', async () => {
    const badCursor = await t.app.inject({
      method: 'GET',
      url: `${urls().items}?cursor=nope`,
    });
    expect(badCursor.statusCode).toBe(400);
    const badId = await t.app.inject({ method: 'GET', url: '/api/v1/public/collections/abc' });
    expect(badId.statusCode).toBe(404);
    const noProfile = await t.app.inject({
      method: 'GET',
      url: '/api/v1/profiles/nadie_aqui/collections',
    });
    expect(noProfile.statusCode).toBe(404);
    const longHandle = await t.app.inject({
      method: 'GET',
      url: `/api/v1/profiles/${'a'.repeat(40)}/collections`,
    });
    expect(longHandle.statusCode).toBe(404);
  });

  it('el test recorre todos los endpoints públicos de colecciones', () => {
    const publicPaths = SHOWCASE_OPERATIONS.filter((op) => op.auth === 'none').map((op) => op.path);
    expect([...visited].sort()).toEqual([...new Set(publicPaths)].sort());
  });
});
