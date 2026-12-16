import { addWishRequestSchema, wishListSchema, wishSchema } from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Wishlist';

/** Contrato OpenAPI de la lista de deseos. */
export const WISHLIST_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/me/wishlist',
    operationId: 'listWishes',
    tag,
    summary: 'Mi lista de deseos, del más reciente al más antiguo',
    auth: 'bearer',
    responses: {
      200: { description: 'Deseos', body: { name: 'WishList', schema: wishListSchema } },
    },
    errors: [401],
  },
  {
    method: 'post',
    path: '/me/wishlist',
    operationId: 'addWish',
    tag,
    summary:
      'Añade un deseo; con ficha de catálogo, avisa cuando se publique un anuncio de venta o cambio que encaje',
    auth: 'bearer',
    requestBody: { name: 'AddWishRequest', schema: addWishRequestSchema },
    responses: {
      201: { description: 'Deseo añadido', body: { name: 'Wish', schema: wishSchema } },
    },
    errors: [400, 401, 409],
  },
  {
    method: 'delete',
    path: '/me/wishlist/{id}',
    operationId: 'removeWish',
    tag,
    summary: 'Quita un deseo propio',
    auth: 'bearer',
    responses: { 204: { description: 'Deseo quitado' } },
    errors: [401, 404],
  },
];
