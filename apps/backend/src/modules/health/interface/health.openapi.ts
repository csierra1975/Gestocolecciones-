import { healthReportSchema, livenessSchema } from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const report = { name: 'HealthReport', schema: healthReportSchema };

/** Contrato OpenAPI de HealthController. */
export const HEALTH_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/health',
    operationId: 'getLiveness',
    tag: 'Health',
    summary: 'Liveness: el proceso responde',
    auth: 'none',
    responses: { 200: { description: 'Vivo', body: { name: 'Liveness', schema: livenessSchema } } },
  },
  {
    method: 'get',
    path: '/health/ready',
    operationId: 'getReadiness',
    tag: 'Health',
    summary: 'Readiness: las dependencias responden',
    auth: 'none',
    responses: {
      200: { description: 'Listo', body: report },
      503: { description: 'Alguna dependencia no responde', body: report },
    },
  },
];
