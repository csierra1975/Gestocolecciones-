import { saveSetRequestSchema, setDetailSchema, setListSchema } from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Sets';

/** Contrato OpenAPI de los sets por completar. */
export const SETS_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/me/sets',
    operationId: 'listSets',
    tag,
    summary: 'Mis sets con su progreso, del más reciente al más antiguo',
    auth: 'bearer',
    responses: {
      200: { description: 'Sets', body: { name: 'SetList', schema: setListSchema } },
    },
    errors: [401],
  },
  {
    method: 'post',
    path: '/me/sets',
    operationId: 'createSet',
    tag,
    summary: 'Define un set por completar dentro de una colección propia',
    auth: 'bearer',
    requestBody: { name: 'SaveSetRequest', schema: saveSetRequestSchema },
    responses: {
      201: { description: 'Set creado', body: { name: 'SetDetail', schema: setDetailSchema } },
    },
    errors: [400, 401, 404, 409],
  },
  {
    method: 'get',
    path: '/me/sets/{id}',
    operationId: 'getSet',
    tag,
    summary: 'Un set propio con cada entrada marcada como conseguida o pendiente',
    auth: 'bearer',
    responses: {
      200: { description: 'Set', body: { name: 'SetDetail', schema: setDetailSchema } },
    },
    errors: [401, 404],
  },
  {
    method: 'put',
    path: '/me/sets/{id}',
    operationId: 'replaceSet',
    tag,
    summary: 'Sustituye el nombre y la lista de entradas de un set propio',
    auth: 'bearer',
    requestBody: { name: 'SaveSetRequest', schema: saveSetRequestSchema },
    responses: {
      200: { description: 'Set actualizado', body: { name: 'SetDetail', schema: setDetailSchema } },
    },
    errors: [400, 401, 404],
  },
  {
    method: 'delete',
    path: '/me/sets/{id}',
    operationId: 'deleteSet',
    tag,
    summary: 'Borra un set propio',
    auth: 'bearer',
    responses: { 204: { description: 'Set borrado' } },
    errors: [401, 404],
  },
];
