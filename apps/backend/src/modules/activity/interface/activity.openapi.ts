import { activityPageSchema, listActivityQuerySchema } from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Activity';
const page = { name: 'ActivityPage', schema: activityPageSchema };

/** Contrato OpenAPI del portal y el feed. */
export const ACTIVITY_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/portal',
    operationId: 'getPortal',
    tag,
    summary: 'Novedades públicas de toda la comunidad (sin cuenta)',
    auth: 'none',
    query: listActivityQuerySchema,
    responses: { 200: { description: 'Novedades', body: page } },
    errors: [400],
  },
  {
    method: 'get',
    path: '/me/feed',
    operationId: 'getMyFeed',
    tag,
    summary: 'Novedades públicas de las personas a las que sigues',
    auth: 'bearer',
    query: listActivityQuerySchema,
    responses: { 200: { description: 'Novedades', body: page } },
    errors: [400, 401],
  },
];
