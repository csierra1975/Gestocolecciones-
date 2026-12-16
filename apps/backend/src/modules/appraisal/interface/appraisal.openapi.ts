import { appraisalQuerySchema } from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

/** Contrato OpenAPI del informe en PDF. */
export const APPRAISAL_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/collections/{collectionId}/appraisal',
    operationId: 'downloadAppraisal',
    tag: 'Appraisal',
    summary:
      'Informe en PDF de una colección propia: ítems en propiedad, estado y lo pagado, para un seguro o una venta',
    auth: 'bearer',
    query: appraisalQuerySchema,
    responses: {
      200: { description: 'Fichero PDF', binaryContentType: 'application/pdf' },
    },
    errors: [400, 401, 404, 429],
  },
];
