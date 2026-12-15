import {
  auditPageSchema,
  blockStatusSchema,
  createReportRequestSchema,
  listAuditQuerySchema,
  listFollowsQuerySchema,
  listReportsQuerySchema,
  profileSummaryPageSchema,
  reportCreatedSchema,
  reportPageSchema,
  reportSchema,
  resolveReportRequestSchema,
} from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Moderation';

/** Contrato OpenAPI de denuncias, bloqueos y cola de moderación. */
export const MODERATION_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'post',
    path: '/reports',
    operationId: 'createReport',
    tag,
    summary:
      'Denuncia un comentario, una colección o un ítem públicos, o a una persona por su alias',
    auth: 'bearer',
    requestBody: { name: 'CreateReportRequest', schema: createReportRequestSchema },
    responses: {
      201: {
        description: 'Denuncia creada',
        body: { name: 'ReportCreated', schema: reportCreatedSchema },
      },
    },
    errors: [400, 401, 403, 404, 409, 429],
  },
  {
    method: 'get',
    path: '/moderation/reports',
    operationId: 'listReports',
    tag,
    summary: 'Cola de moderación: denuncias por estado, las más antiguas primero (queda auditado)',
    auth: 'bearer',
    query: listReportsQuerySchema,
    responses: {
      200: { description: 'Denuncias', body: { name: 'ReportPage', schema: reportPageSchema } },
    },
    errors: [400, 401, 403],
  },
  {
    method: 'get',
    path: '/moderation/reports/{id}',
    operationId: 'getReport',
    tag,
    summary: 'Una denuncia (queda auditado)',
    auth: 'bearer',
    responses: { 200: { description: 'Denuncia', body: { name: 'Report', schema: reportSchema } } },
    errors: [401, 403, 404],
  },
  {
    method: 'post',
    path: '/moderation/reports/{id}/resolve',
    operationId: 'resolveReport',
    tag,
    summary:
      'Cierra una denuncia: sin infracción o con ella (un comentario denunciado se retira al momento)',
    auth: 'bearer',
    requestBody: { name: 'ResolveReportRequest', schema: resolveReportRequestSchema },
    responses: {
      200: { description: 'Denuncia cerrada', body: { name: 'Report', schema: reportSchema } },
    },
    errors: [400, 401, 403, 404, 409],
  },
  {
    method: 'get',
    path: '/moderation/audit',
    operationId: 'listModerationAudit',
    tag,
    summary: 'Diario de auditoría de la moderación (solo administración; también queda auditado)',
    auth: 'bearer',
    query: listAuditQuerySchema,
    responses: {
      200: { description: 'Accesos', body: { name: 'AuditPage', schema: auditPageSchema } },
    },
    errors: [400, 401, 403],
  },
  {
    method: 'get',
    path: '/me/blocks',
    operationId: 'listBlocks',
    tag,
    summary: 'A quién he bloqueado',
    auth: 'bearer',
    query: listFollowsQuerySchema,
    responses: {
      200: {
        description: 'Personas',
        body: { name: 'BlockedPage', schema: profileSummaryPageSchema },
      },
    },
    errors: [400, 401],
  },
  {
    method: 'get',
    path: '/profiles/{handle}/block',
    operationId: 'getBlockStatus',
    tag,
    summary: 'Si la persona autenticada ha bloqueado a este coleccionista',
    auth: 'bearer',
    responses: {
      200: { description: 'Estado', body: { name: 'BlockStatus', schema: blockStatusSchema } },
    },
    errors: [401, 404],
  },
  {
    method: 'put',
    path: '/profiles/{handle}/block',
    operationId: 'blockProfile',
    tag,
    summary: 'Bloquear a un coleccionista: no podrá escribirte ni tú a él (idempotente)',
    auth: 'bearer',
    responses: { 204: { description: 'Bloqueado' } },
    errors: [400, 401, 404],
  },
  {
    method: 'delete',
    path: '/profiles/{handle}/block',
    operationId: 'unblockProfile',
    tag,
    summary: 'Desbloquear a un coleccionista (idempotente)',
    auth: 'bearer',
    responses: { 204: { description: 'Desbloqueado' } },
    errors: [401, 404],
  },
];
