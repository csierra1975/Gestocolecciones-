import {
  createNewsSourceRequestSchema,
  listNewsQuerySchema,
  newsPageSchema,
  newsSourceListSchema,
  newsSourceSchema,
  refreshNewsSourceResponseSchema,
} from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'News';

/** Contrato OpenAPI del agregador de noticias. */
export const NEWS_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/news',
    operationId: 'listNews',
    tag,
    summary:
      'Noticias de las fuentes registradas, la más reciente primero (solo enlaces al original)',
    auth: 'none',
    query: listNewsQuerySchema,
    responses: {
      200: { description: 'Noticias', body: { name: 'NewsPage', schema: newsPageSchema } },
    },
    errors: [400],
  },
  {
    method: 'get',
    path: '/admin/news/sources',
    operationId: 'listNewsSources',
    tag,
    summary:
      'Fuentes de noticias registradas, con el estado de su última descarga (administración)',
    auth: 'bearer',
    responses: {
      200: {
        description: 'Fuentes',
        body: { name: 'NewsSourceList', schema: newsSourceListSchema },
      },
    },
    errors: [401, 403],
  },
  {
    method: 'post',
    path: '/admin/news/sources',
    operationId: 'createNewsSource',
    tag,
    summary: 'Registra una fuente RSS o Atom (solo https; administración)',
    auth: 'bearer',
    requestBody: { name: 'CreateNewsSourceRequest', schema: createNewsSourceRequestSchema },
    responses: {
      201: {
        description: 'Fuente registrada',
        body: { name: 'NewsSource', schema: newsSourceSchema },
      },
    },
    errors: [400, 401, 403, 409],
  },
  {
    method: 'post',
    path: '/admin/news/sources/{id}/refresh',
    operationId: 'refreshNewsSource',
    tag,
    summary: 'Descarga una fuente ahora y devuelve cuántas noticias nuevas trajo (administración)',
    auth: 'bearer',
    responses: {
      200: {
        description: 'Resultado de la descarga',
        body: { name: 'RefreshNewsSourceResponse', schema: refreshNewsSourceResponseSchema },
      },
    },
    errors: [401, 403, 404],
  },
  {
    method: 'delete',
    path: '/admin/news/sources/{id}',
    operationId: 'deleteNewsSource',
    tag,
    summary: 'Borra una fuente y sus noticias (administración)',
    auth: 'bearer',
    responses: { 204: { description: 'Fuente borrada' } },
    errors: [401, 403, 404],
  },
];
