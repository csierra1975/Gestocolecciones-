import type { RequestOptions } from 'node:http';
import type { UndiciRequest } from '@opentelemetry/instrumentation-undici';
import type { Attributes } from '@opentelemetry/api';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-proto';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-proto';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { IORedisInstrumentation } from '@opentelemetry/instrumentation-ioredis';
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg';
import { PinoInstrumentation } from '@opentelemetry/instrumentation-pino';
import { RuntimeNodeInstrumentation } from '@opentelemetry/instrumentation-runtime-node';
import { UndiciInstrumentation } from '@opentelemetry/instrumentation-undici';
import { BatchLogRecordProcessor } from '@opentelemetry/sdk-logs';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import type { StartSdkFromEnvOptions } from '@opentelemetry/sdk-node';
import { BatchSpanProcessor, NoopSpanProcessor } from '@opentelemetry/sdk-trace';
import {
  ATTR_SERVICE_NAME,
  ATTR_SERVICE_VERSION,
  ATTR_URL_FULL,
  ATTR_URL_PATH,
  ATTR_URL_QUERY,
} from '@opentelemetry/semantic-conventions';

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

/** Parámetros de firma de las URLs de fotos: propios (`signature`) y de S3. */
const SIGNED_URL_PARAMS = ['signature', 'X-Amz-Signature', 'X-Amz-Credential'];

const REDACTED = '[REDACTED]';
const PWNED_PASSWORDS_HOST = 'api.pwnedpasswords.com';
const DEFAULT_METRIC_INTERVAL_MS = 60_000;

type TelemetryEnv = Readonly<Record<string, string | undefined>>;
type Signal = 'TRACES' | 'METRICS' | 'LOGS';

/**
 * URL de una llamada saliente sin secretos. RAWG lleva la clave en la consulta, así que no se
 * guarda ninguna consulta; y la ruta de Have I Been Pwned es parte del hash de la contraseña.
 */
export function safeOutgoingUrl(origin: string, path: string): Attributes {
  const url = new URL(path, origin);
  const pathname = url.hostname === PWNED_PASSWORDS_HOST ? `/range/${REDACTED}` : url.pathname;
  return {
    [ATTR_URL_FULL]: `${url.origin}${pathname}`,
    [ATTR_URL_PATH]: pathname,
    ...(url.search ? { [ATTR_URL_QUERY]: REDACTED } : {}),
  };
}

/** Hay colector y la señal no está apagada con `OTEL_<SEÑAL>_EXPORTER=none`. */
function exports(env: TelemetryEnv, signal: Signal): boolean {
  return (
    Boolean(env['OTEL_EXPORTER_OTLP_ENDPOINT']?.trim()) &&
    env[`OTEL_${signal}_EXPORTER`]?.trim().toLowerCase() !== 'none'
  );
}

/** Si la petición va al colector de `OTEL_EXPORTER_OTLP_ENDPOINT`. */
export function isCollector(
  env: TelemetryEnv,
  request: Pick<RequestOptions, 'hostname' | 'port'>,
): boolean {
  const endpoint = env['OTEL_EXPORTER_OTLP_ENDPOINT']?.trim();
  if (!endpoint || !URL.canParse(endpoint)) return false;
  const { hostname, port } = new URL(endpoint);
  return request.hostname === hostname && String(request.port ?? '') === port;
}

function metricIntervalMs(env: TelemetryEnv): number {
  const value = Number(env['OTEL_METRIC_EXPORT_INTERVAL']);
  return Number.isInteger(value) && value > 0 ? value : DEFAULT_METRIC_INTERVAL_MS;
}

/**
 * Configuración del SDK de OpenTelemetry (ADR 013 y 078): trazas, métricas y logs.
 *
 * Sin `OTEL_EXPORTER_OTLP_ENDPOINT` no se exporta nada, pero las trazas se siguen creando
 * (con un procesador vacío) para que los logs lleven `trace_id` y se propague `traceparent`.
 */
export function buildTelemetryOptions(env: TelemetryEnv): StartSdkFromEnvOptions {
  const intervalMs = metricIntervalMs(env);
  return {
    logLevel: env['OTEL_LOG_LEVEL'] ?? 'warn',
    resourceAttributes: {
      [ATTR_SERVICE_NAME]: env['OTEL_SERVICE_NAME'] ?? DEFAULT_SERVICE_NAME,
      ...(env['npm_package_version'] ? { [ATTR_SERVICE_VERSION]: env['npm_package_version'] } : {}),
    },
    // Los exportadores leen el endpoint y las cabeceras de las variables OTEL_EXPORTER_OTLP_*.
    spanProcessors: exports(env, 'TRACES')
      ? [new BatchSpanProcessor({ exporter: new OTLPTraceExporter() })]
      : [new NoopSpanProcessor()],
    metricReaders: exports(env, 'METRICS')
      ? [
          new PeriodicExportingMetricReader({
            exporter: new OTLPMetricExporter(),
            exportIntervalMillis: intervalMs,
            exportTimeoutMillis: Math.min(intervalMs, 30_000),
          }),
        ]
      : [],
    logRecordProcessors: exports(env, 'LOGS')
      ? [new BatchLogRecordProcessor({ exporter: new OTLPLogExporter() })]
      : [],
    instrumentations: [
      new HttpInstrumentation({
        ignoreIncomingRequestHook: (request) =>
          UNTRACED_PATHS.some((path) => request.url?.startsWith(path) ?? false),
        // Los propios envíos al colector: no se miden.
        ignoreOutgoingRequestHook: (request) => isCollector(env, request),
        redactedQueryParamsServer: SIGNED_URL_PARAMS,
      }),
      // `fetch`: las llamadas a IGDB, RAWG, TMDB, BCE...
      new UndiciInstrumentation({
        requireParentforSpans: true,
        startSpanHook: (request: UndiciRequest) => safeOutgoingUrl(request.origin, request.path),
      }),
      // Consultas parametrizadas: el texto no lleva valores (enhancedDatabaseReporting apagado).
      new PgInstrumentation({ requireParentSpan: true, enhancedDatabaseReporting: false }),
      // Solo el comando: las claves llevan IPs y no deben acabar en las trazas.
      new IORedisInstrumentation({
        requireParentSpan: true,
        dbStatementSerializer: (command) => command,
      }),
      // Añade trace_id, span_id y trace_flags a cada log emitido dentro de una traza y, si hay
      // colector, se lo envía ya censurado (la misma línea que sale por la salida estándar).
      new PinoInstrumentation({ disableLogSending: !exports(env, 'LOGS') }),
      // Bucle de eventos, memoria y recolector de basura.
      new RuntimeNodeInstrumentation(),
    ],
  };
}
