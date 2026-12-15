import {
  confirmImportSchema,
  exportJobSchema,
  importJobSchema,
  importRowSchema,
  selectImportRowSchema,
  startExportSchema,
} from '@gestocolecciones/contracts';
import * as z from 'zod';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Imports';
const base = '/collections/{collectionId}/imports';
const job = { name: 'ImportJob', schema: importJobSchema };

const exportsTag = 'Exports';
const exportsBase = '/collections/{collectionId}/exports';
const exportJob = { name: 'ExportJob', schema: exportJobSchema };

/** Contrato OpenAPI de ImportsController y ExportsController. */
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
  {
    method: 'post',
    path: exportsBase,
    operationId: 'startExport',
    tag: exportsTag,
    summary:
      'Prepara en segundo plano una exportación de la colección entera en CSV (mismas columnas que la importación) o JSON',
    auth: 'bearer',
    requestBody: { name: 'StartExportRequest', schema: startExportSchema },
    responses: { 202: { description: 'Exportación creada, preparándose', body: exportJob } },
    errors: [400, 401, 404],
  },
  {
    method: 'get',
    path: `${exportsBase}/{exportId}`,
    operationId: 'getExport',
    tag: exportsTag,
    summary: 'Estado de una exportación (se consulta hasta que está lista)',
    auth: 'bearer',
    responses: { 200: { description: 'Exportación', body: exportJob } },
    errors: [401, 404],
  },
  {
    method: 'get',
    path: `${exportsBase}/{exportId}/file`,
    operationId: 'downloadExport',
    tag: exportsTag,
    summary: 'Descarga el fichero de una exportación lista (durante 24 horas)',
    auth: 'bearer',
    responses: {
      200: { description: 'Fichero CSV o JSON', binaryContentType: 'application/octet-stream' },
    },
    errors: [401, 404, 409],
  },
];
