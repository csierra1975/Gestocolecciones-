import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { IORedisInstrumentation } from '@opentelemetry/instrumentation-ioredis';
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg';
import { PinoInstrumentation } from '@opentelemetry/instrumentation-pino';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import type { StartSdkFromEnvOptions } from '@opentelemetry/sdk-node';
import { BatchSpanProcessor, NoopSpanProcessor } from '@opentelemetry/sdk-trace';
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from '@opentelemetry/semantic-conventions';

export const DEFAULT_SERVICE_NAME = 'gestocolecciones-api';

/** Módulos que parchean las instrumentaciones: el hook ESM solo intercepta estos. */
export const INSTRUMENTED_MODULES = [
  'http',
  'node:http',
  'https',
  'node:https',
  'pg',
  'ioredis',
  'pino',
];

/** Rutas que no merecen traza: las sondas del orquestador se llaman cada pocos segundos. */
const UNTRACED_PATHS = ['/api/v1/health'];

type TelemetryEnv = Readonly<Record<string, string | undefined>>;

/**
 * Configuración del SDK de OpenTelemetry (ADR 013): trazas HTTP, PostgreSQL y Redis, y el
 * trace id en cada log de Pino.
 *
 * Sin `OTEL_EXPORTER_OTLP_ENDPOINT` no se exporta nada, pero las trazas se siguen creando
 * (con un procesador vacío) para que los logs lleven `trace_id` y se propague `traceparent`.
 * Métricas y logs por OTLP quedan fuera de esta fase.
 */
export function buildTelemetryOptions(env: TelemetryEnv): StartSdkFromEnvOptions {
  const endpoint = env['OTEL_EXPORTER_OTLP_ENDPOINT']?.trim();
  return {
    logLevel: env['OTEL_LOG_LEVEL'] ?? 'warn',
    resourceAttributes: {
      [ATTR_SERVICE_NAME]: env['OTEL_SERVICE_NAME'] ?? DEFAULT_SERVICE_NAME,
      ...(env['npm_package_version'] ? { [ATTR_SERVICE_VERSION]: env['npm_package_version'] } : {}),
    },
    // El exportador lee el endpoint y las cabeceras de las variables OTEL_EXPORTER_OTLP_*.
    spanProcessors: endpoint
      ? [new BatchSpanProcessor({ exporter: new OTLPTraceExporter() })]
      : [new NoopSpanProcessor()],
    metricReaders: [],
    logRecordProcessors: [],
    instrumentations: [
      new HttpInstrumentation({
        ignoreIncomingRequestHook: (request) =>
          UNTRACED_PATHS.some((path) => request.url?.startsWith(path) ?? false),
      }),
      // Consultas parametrizadas: el texto no lleva valores (enhancedDatabaseReporting apagado).
      new PgInstrumentation({ requireParentSpan: true, enhancedDatabaseReporting: false }),
      // Solo el comando: las claves llevan IPs y no deben acabar en las trazas.
      new IORedisInstrumentation({
        requireParentSpan: true,
        dbStatementSerializer: (command) => command,
      }),
      // Añade trace_id, span_id y trace_flags a cada log emitido dentro de una traza.
      new PinoInstrumentation({ disableLogSending: true }),
    ],
  };
}
