import { collectionTypeListSchema, collectionTypeSchema } from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

/** Contrato OpenAPI de CollectionTypesController. */
export const TYPE_SYSTEM_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/collection-types',
    operationId: 'listCollectionTypes',
    tag: 'CollectionTypes',
    summary: 'Tipos de colección con sus clases de ítem y campos',
    auth: 'bearer',
    responses: {
      200: {
        description: 'Tipos disponibles',
        body: { name: 'CollectionTypeList', schema: collectionTypeListSchema },
      },
    },
    errors: [401],
  },
  {
    method: 'get',
    path: '/collection-types/{typeId}',
    operationId: 'getCollectionType',
    tag: 'CollectionTypes',
    summary: 'Esquema de un tipo de colección',
    auth: 'bearer',
    responses: {
      200: {
        description: 'Tipo de colección',
        body: { name: 'CollectionType', schema: collectionTypeSchema },
      },
    },
    errors: [401, 404],
  },
];
