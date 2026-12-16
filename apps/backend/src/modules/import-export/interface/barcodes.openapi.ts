import { barcodeMappingSchema, confirmBarcodeRequestSchema } from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Barcodes';

/** Contrato OpenAPI del índice de códigos de barras. */
export const BARCODES_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/barcodes/{barcode}',
    operationId: 'findBarcode',
    tag,
    summary:
      'A qué ficha corresponde un código de barras (EAN-8, UPC-A, EAN-13 o GTIN-14), si alguien ya lo ha identificado',
    auth: 'bearer',
    responses: {
      200: {
        description: 'Ficha del código',
        body: { name: 'BarcodeMapping', schema: barcodeMappingSchema },
      },
    },
    errors: [400, 401, 404],
  },
  {
    method: 'put',
    path: '/barcodes/{barcode}',
    operationId: 'confirmBarcode',
    tag,
    summary:
      'Confirma que un código nuevo es una ficha; un código ya identificado no se reescribe (409)',
    auth: 'bearer',
    requestBody: { name: 'ConfirmBarcodeRequest', schema: confirmBarcodeRequestSchema },
    responses: {
      200: {
        description: 'Código confirmado',
        body: { name: 'BarcodeMapping', schema: barcodeMappingSchema },
      },
    },
    errors: [400, 401, 409, 429],
  },
];
