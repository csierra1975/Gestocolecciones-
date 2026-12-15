import {
  listPublicItemsQuerySchema,
  publicCollectionListSchema,
  publicCollectionSchema,
  publicItemPageSchema,
  publicItemSchema,
} from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Showcase';

/** Contrato OpenAPI de las vistas públicas (sin cuenta). */
export const SHOWCASE_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/profiles/{handle}/collections',
    operationId: 'listProfileCollections',
    tag,
    summary: 'Colecciones públicas de un coleccionista y sus contadores',
    auth: 'none',
    responses: {
      200: {
        description: 'Colecciones públicas',
        body: { name: 'PublicCollectionList', schema: publicCollectionListSchema },
      },
    },
    errors: [404],
  },
  {
    method: 'get',
    path: '/public/collections/{collectionId}',
    operationId: 'getPublicCollection',
    tag,
    summary: 'Colección compartida por enlace o pública (404 si es privada)',
    auth: 'none',
    responses: {
      200: {
        description: 'Colección compartida',
        body: { name: 'PublicCollection', schema: publicCollectionSchema },
      },
    },
    errors: [404],
  },
  {
    method: 'get',
    path: '/public/collections/{collectionId}/items',
    operationId: 'listPublicItems',
    tag,
    summary: 'Ítems no ocultos de una colección compartida, sin datos privados',
    auth: 'none',
    query: listPublicItemsQuerySchema,
    responses: {
      200: {
        description: 'Página de ítems',
        body: { name: 'PublicItemPage', schema: publicItemPageSchema },
      },
    },
    errors: [400, 404],
  },
  {
    method: 'get',
    path: '/public/collections/{collectionId}/items/{itemId}',
    operationId: 'getPublicItem',
    tag,
    summary: 'Ítem no oculto de una colección compartida, sin datos privados',
    auth: 'none',
    responses: {
      200: { description: 'Ítem', body: { name: 'PublicItem', schema: publicItemSchema } },
    },
    errors: [404],
  },
];
