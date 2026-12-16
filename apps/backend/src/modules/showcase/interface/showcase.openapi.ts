import {
  listPublicItemsQuerySchema,
  publicCollectionListSchema,
  publicCollectionSchema,
  publicItemPageSchema,
  publicItemSchema,
  shareQuerySchema,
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

const shareErrors = [400, 404] as const;

/** Contrato OpenAPI de las páginas y tarjetas para redes (ADR 061). */
export const SHARE_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/share/c/{collectionId}',
    operationId: 'getCollectionSharePage',
    tag,
    summary:
      'Página para redes de una colección compartida: Open Graph y redirección a la vista pública',
    auth: 'none',
    query: shareQuerySchema,
    responses: { 200: { description: 'Página HTML', binaryContentType: 'text/html' } },
    errors: [...shareErrors],
  },
  {
    method: 'get',
    path: '/share/c/{collectionId}/card.png',
    operationId: 'getCollectionShareCard',
    tag,
    summary: 'Tarjeta PNG de 1200×630 de una colección compartida',
    auth: 'none',
    query: shareQuerySchema,
    responses: { 200: { description: 'Imagen PNG', binaryContentType: 'image/png' } },
    errors: [...shareErrors, 429],
  },
  {
    method: 'get',
    path: '/share/c/{collectionId}/i/{itemId}',
    operationId: 'getItemSharePage',
    tag,
    summary: 'Página para redes de un ítem compartido: Open Graph y redirección a la vista pública',
    auth: 'none',
    query: shareQuerySchema,
    responses: { 200: { description: 'Página HTML', binaryContentType: 'text/html' } },
    errors: [...shareErrors],
  },
  {
    method: 'get',
    path: '/share/c/{collectionId}/i/{itemId}/card.png',
    operationId: 'getItemShareCard',
    tag,
    summary: 'Tarjeta PNG de 1200×630 de un ítem compartido',
    auth: 'none',
    query: shareQuerySchema,
    responses: { 200: { description: 'Imagen PNG', binaryContentType: 'image/png' } },
    errors: [...shareErrors, 429],
  },
];
