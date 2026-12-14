import { BatchSpanProcessor, NoopSpanProcessor } from '@opentelemetry/sdk-trace';
import { buildTelemetryOptions, DEFAULT_SERVICE_NAME } from './telemetry-options.js';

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

  it('solo trazas: sin métricas ni logs por OTLP', () => {
    const options = buildTelemetryOptions({});

    expect(options.metricReaders).toEqual([]);
    expect(options.logRecordProcessors).toEqual([]);
  });

  it('instrumenta HTTP, PostgreSQL, Redis y Pino', () => {
    const names = buildTelemetryOptions({})
      .instrumentations?.flat()
      .map((instrumentation) => instrumentation.instrumentationName);

    expect(names).toEqual([
      '@opentelemetry/instrumentation-http',
      '@opentelemetry/instrumentation-pg',
      '@opentelemetry/instrumentation-ioredis',
      '@opentelemetry/instrumentation-pino',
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
