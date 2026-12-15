import {
  confirmImportSchema,
  importJobSchema,
  importRowSchema,
  selectImportRowSchema,
} from '@gestocolecciones/contracts';
import * as z from 'zod';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Imports';
const base = '/collections/{collectionId}/imports';
const job = { name: 'ImportJob', schema: importJobSchema };

/** Contrato OpenAPI de ImportsController. */
export const IMPORT_EXPORT_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: `${base}/template`,
    operationId: 'getImportTemplate',
    tag,
    summary: 'Plantilla CSV con las columnas que entiende la importación en esta colección',
    auth: 'bearer',
    responses: { 200: { description: 'Cabecera CSV', binaryContentType: 'text/csv' } },
    errors: [401, 404],
  },
  {
    method: 'post',
    path: base,
    operationId: 'startImport',
    tag,
    summary:
      'Sube un CSV (UTF-8, separador coma o punto y coma, máximo 5 MB y 5.000 filas) y empieza a identificar sus filas en segundo plano',
    auth: 'bearer',
    query: z.object({ fileName: z.string().max(200).optional() }),
    binaryRequestBody: ['text/csv'],
    responses: { 202: { description: 'Importación creada, identificándose', body: job } },
    errors: [400, 401, 404, 413],
  },
  {
    method: 'get',
    path: `${base}/{importId}`,
    operationId: 'getImport',
    tag,
    summary: 'Estado de una importación y sus filas (se consulta mientras avanza)',
    auth: 'bearer',
    responses: { 200: { description: 'Importación', body: job } },
    errors: [401, 404],
  },
  {
    method: 'put',
    path: `${base}/{importId}/rows/{line}/selection`,
    operationId: 'selectImportRow',
    tag,
    summary: 'Decide una fila en la revisión: un candidato, alta manual u omitirla',
    auth: 'bearer',
    requestBody: { name: 'SelectImportRowRequest', schema: selectImportRowSchema },
    responses: {
      200: {
        description: 'Fila actualizada',
        body: { name: 'ImportRow', schema: importRowSchema },
      },
    },
    errors: [400, 401, 404, 409],
  },
  {
    method: 'post',
    path: `${base}/{importId}/confirm`,
    operationId: 'confirmImport',
    tag,
    summary:
      'Confirma la revisión y crea los ítems en segundo plano (idempotente: repetirlo no duplica)',
    auth: 'bearer',
    requestBody: { name: 'ConfirmImportRequest', schema: confirmImportSchema },
    responses: { 202: { description: 'Importando', body: job } },
    errors: [400, 401, 404, 409],
  },
  {
    method: 'post',
    path: `${base}/{importId}/undo`,
    operationId: 'undoImport',
    tag,
    summary: 'Deshace una importación terminada (durante 24 horas): borra los ítems que creó',
    auth: 'bearer',
    responses: { 200: { description: 'Importación deshecha', body: job } },
    errors: [401, 404, 409],
  },
];
