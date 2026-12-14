import { catalogEntrySchema, platformListSchema } from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

/** Contrato OpenAPI de PlatformsController y CatalogEntriesController. */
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
  {
    method: 'get',
    path: '/catalog/entries/{entryId}',
    operationId: 'getCatalogEntry',
    tag: 'Catalog',
    summary: 'Ficha compartida de una obra, con la atribución a su proveedor',
    auth: 'bearer',
    responses: {
      200: {
        description: 'Ficha con los datos del proveedor y la página de la obra en él',
        body: { name: 'CatalogEntry', schema: catalogEntrySchema },
      },
    },
    errors: [401, 404],
  },
];
