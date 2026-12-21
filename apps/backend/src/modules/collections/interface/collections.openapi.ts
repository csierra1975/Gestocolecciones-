import {
  collectionStatsSchema,
  collectionListSchema,
  collectionSchema,
  createCollectionRequestSchema,
  updateCollectionRequestSchema,
  updateCustomFieldsRequestSchema,
} from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const collection = { name: 'Collection', schema: collectionSchema };
const tag = 'Collections';

/** Contrato OpenAPI de CollectionsController. */
export const COLLECTIONS_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/collections',
    operationId: 'listCollections',
    tag,
    summary: 'Mis colecciones, de la más reciente a la más antigua',
    auth: 'bearer',
    responses: {
      200: {
        description: 'Colecciones',
        body: { name: 'CollectionList', schema: collectionListSchema },
      },
    },
    errors: [401],
  },
  {
    method: 'post',
    path: '/collections',
    operationId: 'createCollection',
    tag,
    summary: 'Crea una colección (moneda por defecto: EUR)',
    auth: 'bearer',
    requestBody: { name: 'CreateCollectionRequest', schema: createCollectionRequestSchema },
    responses: { 201: { description: 'Creada; ETag con su versión', body: collection } },
    errors: [400, 401],
  },
  {
    method: 'get',
    path: '/collections/{collectionId}',
    operationId: 'getCollection',
    tag,
    summary: 'Detalle de una colección propia (ETag con su versión)',
    auth: 'bearer',
    responses: { 200: { description: 'Colección', body: collection } },
    errors: [401, 404],
  },
  {
    method: 'patch',
    path: '/collections/{collectionId}',
    operationId: 'updateCollection',
    tag,
    summary: 'Edita una colección (JSON Merge Patch; If-Match opcional para bloqueo optimista)',
    auth: 'bearer',
    requestBody: { name: 'UpdateCollectionRequest', schema: updateCollectionRequestSchema },
    requestHeaders: [{ name: 'If-Match', description: 'ETag de la versión editada (W/"n")' }],
    responses: { 200: { description: 'Editada; ETag con la nueva versión', body: collection } },
    errors: [400, 401, 404, 409],
  },
  {
    method: 'post',
    path: '/collections/{collectionId}/share-link',
    operationId: 'renewShareLink',
    tag,
    summary: 'Cambia el enlace secreto; el anterior deja de funcionar (409 si es pública)',
    auth: 'bearer',
    requestHeaders: [{ name: 'If-Match', description: 'ETag de la versión vista (W/"n")' }],
    responses: {
      200: { description: 'Enlace cambiado; ETag con la nueva versión', body: collection },
    },
    errors: [401, 404, 409],
  },
  {
    method: 'get',
    path: '/collections/{collectionId}/stats',
    operationId: 'getCollectionStats',
    tag,
    summary: 'Resumen de una colección propia: recuentos, importes por moneda y altas por mes',
    auth: 'bearer',
    responses: {
      200: {
        description: 'Estadísticas de la colección',
        body: { name: 'CollectionStats', schema: collectionStatsSchema },
      },
    },
    errors: [401, 404],
  },
  {
    method: 'put',
    path: '/collections/{collectionId}/custom-fields',
    operationId: 'updateCustomFields',
    tag,
    summary: 'Sustituye los campos personalizados de una colección (If-Match opcional)',
    auth: 'bearer',
    requestBody: { name: 'UpdateCustomFieldsRequest', schema: updateCustomFieldsRequestSchema },
    requestHeaders: [{ name: 'If-Match', description: 'ETag de la versión editada (W/"n")' }],
    responses: {
      200: { description: 'Campos guardados; ETag con la nueva versión', body: collection },
    },
    errors: [400, 401, 404, 409],
  },
  {
    method: 'delete',
    path: '/collections/{collectionId}',
    operationId: 'deleteCollection',
    tag,
    summary: 'Borra una colección propia y sus ítems',
    auth: 'bearer',
    responses: { 204: { description: 'Borrada' } },
    errors: [401, 404],
  },
];
