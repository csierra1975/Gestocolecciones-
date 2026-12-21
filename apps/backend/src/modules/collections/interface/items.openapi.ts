import {
  createItemRequestSchema,
  itemPageSchema,
  itemSchema,
  listItemsQuerySchema,
  updateItemRequestSchema,
} from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const item = { name: 'Item', schema: itemSchema };
const tag = 'Items';
const base = '/collections/{collectionId}/items';

/** Contrato OpenAPI de ItemsController. */
export const ITEMS_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: base,
    operationId: 'listItems',
    tag,
    summary: 'Ítems de una colección propia con filtros, orden y paginación por cursor',
    queryNote:
      'Filtros por campos específicos del tipo con el prefijo `attr.` (p. ej. `attr.region=pal`, `attr.hasManual=true`, `attr.languages=es`). Las claves se validan contra el esquema: una clave desconocida da 400 `unknown_field`. Los campos propios de la colección se filtran igual con el prefijo `cf.` y su clave (p. ej. `cf.cf_a1b2c3d4=o_x9y8z7w6`). Entre los dos prefijos se admiten como mucho 10 filtros. `value` es el precio de compra por unidad, convertido a la moneda de la colección. Los ítems sin el dato por el que se ordena o agrupa van siempre al final.',
    auth: 'bearer',
    query: listItemsQuerySchema,
    responses: {
      200: { description: 'Página de ítems', body: { name: 'ItemPage', schema: itemPageSchema } },
    },
    errors: [400, 401, 404],
  },
  {
    method: 'post',
    path: base,
    operationId: 'createItem',
    tag,
    summary: 'Alta manual de un ítem en una colección propia',
    auth: 'bearer',
    requestBody: { name: 'CreateItemRequest', schema: createItemRequestSchema },
    responses: { 201: { description: 'Creado; ETag con su versión', body: item } },
    errors: [400, 401, 404],
  },
  {
    method: 'get',
    path: `${base}/{itemId}`,
    operationId: 'getItem',
    tag,
    summary: 'Detalle de un ítem propio (ETag con su versión)',
    auth: 'bearer',
    responses: { 200: { description: 'Ítem', body: item } },
    errors: [401, 404],
  },
  {
    method: 'patch',
    path: `${base}/{itemId}`,
    operationId: 'updateItem',
    tag,
    summary: 'Edita un ítem (JSON Merge Patch; If-Match opcional para bloqueo optimista)',
    auth: 'bearer',
    requestBody: { name: 'UpdateItemRequest', schema: updateItemRequestSchema },
    requestHeaders: [{ name: 'If-Match', description: 'ETag de la versión editada (W/"n")' }],
    responses: { 200: { description: 'Editado; ETag con la nueva versión', body: item } },
    errors: [400, 401, 404, 409],
  },
  {
    method: 'delete',
    path: `${base}/{itemId}`,
    operationId: 'deleteItem',
    tag,
    summary: 'Borra un ítem propio',
    auth: 'bearer',
    responses: { 204: { description: 'Borrado' } },
    errors: [401, 404],
  },
];
