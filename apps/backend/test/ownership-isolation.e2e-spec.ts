import {
  collectionListSchema,
  collectionSchema,
  itemPageSchema,
  itemSchema,
  problemDetailsSchema,
} from '@gestocolecciones/contracts';
import type { HttpMethod } from '../src/openapi/api-operation.js';
import { API_OPERATIONS } from '../src/openapi/api-operations.js';
import { signInAs } from './support/auth.js';
import { aCollectionRequest, aGameRequest } from './support/collections.mother.js';
import { ADA, BOB } from './support/personas.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const API = '/api/v1';
/** Una importación cualquiera: para Bob, la de Ada no existe. */
const IMPORT_ID = '00000000-0000-7000-8000-0000000d0001';
const EXPORT_ID = '00000000-0000-7000-8000-0000000f0001';

/** Recursos de Ada sobre los que Bob lo intenta. */
interface Owned {
  readonly collectionId: string;
  readonly itemId: string;
}

interface IsolationCase {
  readonly method: HttpMethod;
  /** Ruta del contrato OpenAPI, para comprobar que no falta ningún endpoint. */
  readonly path: string;
  readonly url: (owned: Owned) => string;
  readonly payload?: object;
  readonly expectedCode: string;
}

/**
 * Un caso por endpoint con recursos de un usuario. Si se añade un endpoint bajo
 * /collections sin su caso, falla el test de cobertura del final.
 */
const CASES: readonly IsolationCase[] = [
  {
    method: 'get',
    path: '/collections/{collectionId}',
    url: (o) => `/collections/${o.collectionId}`,
    expectedCode: 'collection_not_found',
  },
  {
    method: 'patch',
    path: '/collections/{collectionId}',
    url: (o) => `/collections/${o.collectionId}`,
    payload: { name: 'Mía' },
    expectedCode: 'collection_not_found',
  },
  {
    method: 'delete',
    path: '/collections/{collectionId}',
    url: (o) => `/collections/${o.collectionId}`,
    expectedCode: 'collection_not_found',
  },
  {
    method: 'put',
    path: '/collections/{collectionId}/custom-fields',
    url: (o) => `/collections/${o.collectionId}/custom-fields`,
    payload: { fields: [{ label: 'Mío', dataType: 'text' }] },
    expectedCode: 'collection_not_found',
  },
  {
    method: 'post',
    path: '/collections/{collectionId}/share-link',
    url: (o) => `/collections/${o.collectionId}/share-link`,
    expectedCode: 'collection_not_found',
  },
  {
    method: 'get',
    path: '/collections/{collectionId}/stats',
    url: (o) => `/collections/${o.collectionId}/stats`,
    expectedCode: 'collection_not_found',
  },
  {
    method: 'get',
    path: '/collections/{collectionId}/items',
    url: (o) => `/collections/${o.collectionId}/items?status=owned&attr.region=pal`,
    expectedCode: 'collection_not_found',
  },
  {
    method: 'post',
    path: '/collections/{collectionId}/items',
    url: (o) => `/collections/${o.collectionId}/items`,
    payload: aGameRequest({ title: 'Colado' }),
    expectedCode: 'collection_not_found',
  },
  {
    method: 'get',
    path: '/collections/{collectionId}/items/{itemId}',
    url: (o) => `/collections/${o.collectionId}/items/${o.itemId}`,
    expectedCode: 'item_not_found',
  },
  {
    method: 'patch',
    path: '/collections/{collectionId}/items/{itemId}',
    url: (o) => `/collections/${o.collectionId}/items/${o.itemId}`,
    payload: { title: 'Mío', attributes: { region: null } },
    // La edición valida antes la colección (su tipo decide los atributos): ajena = no existe.
    expectedCode: 'collection_not_found',
  },
  {
    method: 'delete',
    path: '/collections/{collectionId}/items/{itemId}',
    url: (o) => `/collections/${o.collectionId}/items/${o.itemId}`,
    expectedCode: 'item_not_found',
  },
  {
    method: 'get',
    path: '/collections/{collectionId}/items/{itemId}/photos',
    url: (o) => `/collections/${o.collectionId}/items/${o.itemId}/photos`,
    expectedCode: 'item_not_found',
  },
  {
    method: 'post',
    path: '/collections/{collectionId}/items/{itemId}/photos',
    url: (o) => `/collections/${o.collectionId}/items/${o.itemId}/photos`,
    // Aunque el cuerpo no sea una imagen, primero se comprueba de quién es el ítem.
    payload: { not: 'an image' },
    expectedCode: 'item_not_found',
  },
  {
    method: 'patch',
    path: '/collections/{collectionId}/items/{itemId}/photos/{photoId}',
    url: (o) =>
      `/collections/${o.collectionId}/items/${o.itemId}/photos/00000000-0000-7000-8000-0000000f0001`,
    payload: { component: 'box', defects: [] },
    expectedCode: 'item_not_found',
  },
  {
    method: 'delete',
    path: '/collections/{collectionId}/items/{itemId}/photos/{photoId}',
    url: (o) =>
      `/collections/${o.collectionId}/items/${o.itemId}/photos/00000000-0000-7000-8000-0000000f0001`,
    expectedCode: 'item_not_found',
  },
  {
    method: 'get',
    path: '/collections/{collectionId}/value-history',
    url: (o) => `/collections/${o.collectionId}/value-history`,
    expectedCode: 'collection_not_found',
  },
  {
    method: 'get',
    path: '/collections/{collectionId}/items/{itemId}/market-value',
    url: (o) => `/collections/${o.collectionId}/items/${o.itemId}/market-value`,
    expectedCode: 'collection_not_found',
  },
  {
    method: 'get',
    path: '/collections/{collectionId}/appraisal',
    url: (o) => `/collections/${o.collectionId}/appraisal`,
    expectedCode: 'collection_not_found',
  },
  {
    method: 'get',
    path: '/collections/{collectionId}/imports/template',
    url: (o) => `/collections/${o.collectionId}/imports/template`,
    expectedCode: 'collection_not_found',
  },
  {
    method: 'post',
    path: '/collections/{collectionId}/imports',
    url: (o) => `/collections/${o.collectionId}/imports`,
    payload: { csv: 'title' },
    expectedCode: 'collection_not_found',
  },
  {
    method: 'get',
    path: '/collections/{collectionId}/imports/{importId}',
    url: (o) => `/collections/${o.collectionId}/imports/${IMPORT_ID}`,
    expectedCode: 'import_not_found',
  },
  {
    method: 'put',
    path: '/collections/{collectionId}/imports/{importId}/rows/{line}/selection',
    url: (o) => `/collections/${o.collectionId}/imports/${IMPORT_ID}/rows/2/selection`,
    payload: { selection: { kind: 'skip' } },
    expectedCode: 'import_not_found',
  },
  {
    method: 'post',
    path: '/collections/{collectionId}/imports/{importId}/confirm',
    url: (o) => `/collections/${o.collectionId}/imports/${IMPORT_ID}/confirm`,
    payload: { unresolved: 'skip' },
    expectedCode: 'import_not_found',
  },
  {
    method: 'post',
    path: '/collections/{collectionId}/imports/{importId}/undo',
    url: (o) => `/collections/${o.collectionId}/imports/${IMPORT_ID}/undo`,
    expectedCode: 'import_not_found',
  },
  {
    method: 'post',
    path: '/collections/{collectionId}/exports',
    url: (o) => `/collections/${o.collectionId}/exports`,
    payload: { format: 'csv' },
    expectedCode: 'collection_not_found',
  },
  {
    method: 'get',
    path: '/collections/{collectionId}/exports/{exportId}',
    url: (o) => `/collections/${o.collectionId}/exports/${EXPORT_ID}`,
    expectedCode: 'export_not_found',
  },
  {
    method: 'get',
    path: '/collections/{collectionId}/exports/{exportId}/file',
    url: (o) => `/collections/${o.collectionId}/exports/${EXPORT_ID}/file`,
    expectedCode: 'export_not_found',
  },
];

/** Endpoints sin recurso de un usuario concreto: cada uno responde solo con lo propio. */
const OWN_SCOPE_ONLY = new Set(['get /collections', 'post /collections']);

describe('Aislamiento entre usuarios en colecciones e ítems (e2e)', () => {
  let t: TestApp;
  let ada: { authorization: string };
  let bob: { authorization: string };
  let owned: Owned;

  const call = (
    headers: Record<string, string>,
    method: HttpMethod,
    url: string,
    payload?: object,
  ) =>
    t.app.inject({
      method: method.toUpperCase() as Uppercase<HttpMethod>,
      url: `${API}${url}`,
      headers,
      ...(payload ? { payload } : {}),
    });

  /** Lo que Ada ve de sus recursos: no debe cambiar por nada que haga Bob. */
  const adaView = async () => {
    const collection = await call(ada, 'get', `/collections/${owned.collectionId}`);
    const item = await call(ada, 'get', `/collections/${owned.collectionId}/items/${owned.itemId}`);
    const items = await call(ada, 'get', `/collections/${owned.collectionId}/items`);
    return {
      collection: collectionSchema.parse(collection.json()),
      item: itemSchema.parse(item.json()),
      items: itemPageSchema.parse(items.json()).items.map((i) => i.id),
    };
  };

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, ADA);
    bob = await signInAs(t, BOB);
    const collection = collectionSchema.parse(
      (await call(ada, 'post', '/collections', aCollectionRequest())).json(),
    );
    const item = itemSchema.parse(
      (await call(ada, 'post', `/collections/${collection.id}/items`, aGameRequest())).json(),
    );
    owned = { collectionId: collection.id, itemId: item.id };
  });

  afterEach(async () => {
    await t.close();
  });

  it.each(CASES)(
    'Bob recibe 404 en $method $path y los datos de Ada no cambian',
    async ({ method, url, payload, expectedCode }) => {
      const before = await adaView();

      const res = await call(bob, method, url(owned), payload);

      expect(res.statusCode).toBe(404);
      expect(problemDetailsSchema.parse(res.json()).code).toBe(expectedCode);
      expect(await adaView()).toEqual(before);
    },
  );

  it('Bob no ve las colecciones de Ada en su lista y lo que crea es solo suyo', async () => {
    const empty = await call(bob, 'get', '/collections');
    expect(collectionListSchema.parse(empty.json()).items).toEqual([]);

    const bobs = collectionSchema.parse(
      (await call(bob, 'post', '/collections', aCollectionRequest({ name: 'De Bob' }))).json(),
    );
    const adaList = collectionListSchema.parse((await call(ada, 'get', '/collections')).json());
    expect(adaList.items.map((c) => c.id)).toEqual([owned.collectionId]);
    expect((await call(ada, 'get', `/collections/${bobs.id}`)).statusCode).toBe(404);
  });

  it('un ítem de Ada no se alcanza por la colección de Bob', async () => {
    const bobs = collectionSchema.parse(
      (await call(bob, 'post', '/collections', aCollectionRequest({ name: 'De Bob' }))).json(),
    );
    const res = await call(bob, 'get', `/collections/${bobs.id}/items/${owned.itemId}`);
    expect(res.statusCode).toBe(404);
    expect(problemDetailsSchema.parse(res.json()).code).toBe('item_not_found');
  });

  it('cada endpoint de colecciones e ítems tiene su caso de aislamiento', () => {
    const covered = new Set(CASES.map((c) => `${c.method} ${c.path}`));
    const missing = API_OPERATIONS.filter((op) => op.path.startsWith('/collections'))
      .map((op) => `${op.method} ${op.path}`)
      .filter((key) => !covered.has(key) && !OWN_SCOPE_ONLY.has(key));
    expect(missing).toEqual([]);
  });
});
