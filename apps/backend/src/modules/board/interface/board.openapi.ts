import {
  adPageSchema,
  adSchema,
  createAdRequestSchema,
  listAdsQuerySchema,
  listMyAdsQuerySchema,
} from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Board';
const ad = { name: 'Ad', schema: adSchema };

/** Contrato OpenAPI del tablón de anuncios. */
export const BOARD_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/board/ads',
    operationId: 'listAds',
    tag,
    summary: 'Tablón público: anuncios abiertos y sin caducar, el más reciente primero',
    auth: 'none',
    query: listAdsQuerySchema,
    responses: { 200: { description: 'Anuncios', body: { name: 'AdPage', schema: adPageSchema } } },
    errors: [400],
  },
  {
    method: 'get',
    path: '/board/ads/{id}',
    operationId: 'getAd',
    tag,
    summary: 'Un anuncio abierto del tablón',
    auth: 'none',
    responses: { 200: { description: 'Anuncio', body: ad } },
    errors: [404],
  },
  {
    method: 'get',
    path: '/me/ads',
    operationId: 'listMyAds',
    tag,
    summary: 'Mis anuncios, abiertos y cerrados',
    auth: 'bearer',
    query: listMyAdsQuerySchema,
    responses: {
      200: { description: 'Mis anuncios', body: { name: 'MyAdPage', schema: adPageSchema } },
    },
    errors: [400, 401],
  },
  {
    method: 'post',
    path: '/me/ads',
    operationId: 'createAd',
    tag,
    summary:
      'Publica un anuncio de venta, compra o cambio (hace falta perfil; sin enlaces ni correos; con límites por día)',
    auth: 'bearer',
    requestBody: { name: 'CreateAdRequest', schema: createAdRequestSchema },
    responses: { 201: { description: 'Anuncio publicado', body: ad } },
    errors: [400, 401, 409, 429],
  },
  {
    method: 'post',
    path: '/me/ads/{id}/close',
    operationId: 'closeAd',
    tag,
    summary: 'Cierra un anuncio propio (vendido, encontrado o retirado)',
    auth: 'bearer',
    responses: { 200: { description: 'Anuncio cerrado', body: ad } },
    errors: [401, 404, 409],
  },
  {
    method: 'delete',
    path: '/me/ads/{id}',
    operationId: 'deleteAd',
    tag,
    summary: 'Borra un anuncio propio',
    auth: 'bearer',
    responses: { 204: { description: 'Anuncio borrado' } },
    errors: [401, 404],
  },
];
