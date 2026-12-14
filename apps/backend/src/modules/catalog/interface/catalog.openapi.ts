import { platformListSchema } from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

/** Contrato OpenAPI de PlatformsController. */
export const CATALOG_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/platforms',
    operationId: 'listPlatforms',
    tag: 'Platforms',
    summary: 'Catálogo de plataformas',
    auth: 'bearer',
    responses: {
      200: {
        description: 'Plataformas ordenadas por fabricante, generación y nombre',
        body: { name: 'PlatformList', schema: platformListSchema },
      },
    },
    errors: [401],
  },
];
