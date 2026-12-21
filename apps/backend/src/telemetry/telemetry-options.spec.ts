import { BatchSpanProcessor, NoopSpanProcessor } from '@opentelemetry/sdk-trace';
import {
  buildTelemetryOptions,
  DEFAULT_SERVICE_NAME,
  isCollector,
  safeOutgoingUrl,
} from './telemetry-options.js';

describe('buildTelemetryOptions', () => {
  it('sin OTEL_EXPORTER_OTLP_ENDPOINT no exporta, pero sigue creando trazas', () => {
    const options = buildTelemetryOptions({});

    expect(options.spanProcessors).toHaveLength(1);
    expect(options.spanProcessors?.[0]).toBeInstanceOf(NoopSpanProcessor);
  });

  it('con OTEL_EXPORTER_OTLP_ENDPOINT exporta por OTLP en lotes', () => {
    const options = buildTelemetryOptions({ OTEL_EXPORTER_OTLP_ENDPOINT: 'http://collector:4318' });

    expect(options.spanProcessors?.[0]).toBeInstanceOf(BatchSpanProcessor);
  });

  it('un endpoint vacío cuenta como no configurado', () => {
    const options = buildTelemetryOptions({ OTEL_EXPORTER_OTLP_ENDPOINT: '  ' });

    expect(options.spanProcessors?.[0]).toBeInstanceOf(NoopSpanProcessor);
  });

  it('con colector exporta también métricas y logs; sin él, nada', () => {
    const off = buildTelemetryOptions({});
    const on = buildTelemetryOptions({ OTEL_EXPORTER_OTLP_ENDPOINT: 'http://collector:4318' });

    expect(off.metricReaders).toEqual([]);
    expect(off.logRecordProcessors).toEqual([]);
    expect(on.metricReaders).toHaveLength(1);
    expect(on.logRecordProcessors).toHaveLength(1);
  });

  it('cada señal se apaga con OTEL_<SEÑAL>_EXPORTER=none', () => {
    const options = buildTelemetryOptions({
      OTEL_EXPORTER_OTLP_ENDPOINT: 'http://collector:4318',
      OTEL_TRACES_EXPORTER: 'none',
      OTEL_METRICS_EXPORTER: 'none',
      OTEL_LOGS_EXPORTER: 'none',
    });

    expect(options.spanProcessors?.[0]).toBeInstanceOf(NoopSpanProcessor);
    expect(options.metricReaders).toEqual([]);
    expect(options.logRecordProcessors).toEqual([]);
  });

  it('un intervalo de métricas no válido no impide arrancar', () => {
    const options = buildTelemetryOptions({
      OTEL_EXPORTER_OTLP_ENDPOINT: 'http://collector:4318',
      OTEL_METRIC_EXPORT_INTERVAL: 'abc',
    });

    expect(options.metricReaders).toHaveLength(1);
  });

  it('las llamadas salientes no guardan la consulta (la clave de RAWG va en ella)', () => {
    const attributes = safeOutgoingUrl('https://api.rawg.io', '/api/games?key=secreta&search=ico');

    expect(attributes['url.full']).toBe('https://api.rawg.io/api/games');
    expect(JSON.stringify(attributes)).not.toContain('secreta');
  });

  it('reconoce las llamadas al propio colector para no medirlas', () => {
    const env = { OTEL_EXPORTER_OTLP_ENDPOINT: 'http://collector:4318/' };

    expect(isCollector(env, { hostname: 'collector', port: '4318' })).toBe(true);
    expect(isCollector(env, { hostname: 's3.example.com', port: 443 })).toBe(false);
    expect(isCollector({}, { hostname: 'collector', port: '4318' })).toBe(false);
  });

  it('las llamadas a Have I Been Pwned no guardan el prefijo del hash', () => {
    const attributes = safeOutgoingUrl('https://api.pwnedpasswords.com', '/range/21BD1');

    expect(JSON.stringify(attributes)).not.toContain('21BD1');
  });

  it('instrumenta HTTP, fetch, PostgreSQL, Redis, Pino y Node', () => {
    const names = buildTelemetryOptions({})
      .instrumentations?.flat()
      .map((instrumentation) => instrumentation.instrumentationName);

    expect(names).toEqual([
      '@opentelemetry/instrumentation-http',
      '@opentelemetry/instrumentation-undici',
      '@opentelemetry/instrumentation-pg',
      '@opentelemetry/instrumentation-ioredis',
      '@opentelemetry/instrumentation-pino',
      '@opentelemetry/instrumentation-runtime-node',
    ]);
  });

  it('nombre del servicio por defecto o el de OTEL_SERVICE_NAME', () => {
    expect(buildTelemetryOptions({}).resourceAttributes).toMatchObject({
      'service.name': DEFAULT_SERVICE_NAME,
    });
    expect(
      buildTelemetryOptions({ OTEL_SERVICE_NAME: 'api-staging' }).resourceAttributes,
    ).toMatchObject({ 'service.name': 'api-staging' });
  });
});
