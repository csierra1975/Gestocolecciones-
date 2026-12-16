import { collectionValueHistorySchema, itemMarketValueSchema } from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Valuation';

/** Contrato OpenAPI del valor de mercado (ADR 062). */
export const VALUATION_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/collections/{collectionId}/items/{itemId}/market-value',
    operationId: 'getItemMarketValue',
    tag,
    summary:
      'Valor de mercado estimado de un ítem propio, con su fuente, número de datos e histórico semanal',
    auth: 'bearer',
    responses: {
      200: {
        description: 'Estimación (o null si no hay datos suficientes)',
        body: { name: 'ItemMarketValue', schema: itemMarketValueSchema },
      },
    },
    errors: [401, 404],
  },
  {
    method: 'get',
    path: '/collections/{collectionId}/value-history',
    operationId: 'getCollectionValueHistory',
    tag,
    summary: 'Evolución semanal del valor estimado de una colección propia frente a lo pagado',
    auth: 'bearer',
    responses: {
      200: {
        description: 'Histórico semanal',
        body: { name: 'CollectionValueHistory', schema: collectionValueHistorySchema },
      },
    },
    errors: [401, 404],
  },
];
