import { context, metrics, SpanStatusCode, trace } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import {
  AggregationTemporality,
  InMemoryMetricExporter,
  MeterProvider,
  PeriodicExportingMetricReader,
} from '@opentelemetry/sdk-metrics';
import {
  InMemorySpanExporter,
  SimpleSpanProcessor,
  TracerProvider,
} from '@opentelemetry/sdk-trace';
import { InProcessEventBus } from '../in-process-event-bus.js';
import { inSpan, runJob } from './telemetry.js';

describe('telemetría propia', () => {
  const spans = new InMemorySpanExporter();
  const exporter = new InMemoryMetricExporter(AggregationTemporality.DELTA);
  const meterProvider = new MeterProvider({
    readers: [new PeriodicExportingMetricReader({ exporter, exportIntervalMillis: 3_600_000 })],
  });

  /** Atributos y valor de cada punto de una métrica desde la última lectura. */
  async function pointsOf(name: string) {
    exporter.reset();
    await meterProvider.forceFlush();
    return exporter
      .getMetrics()
      .flatMap((resource) => resource.scopeMetrics)
      .flatMap((scope) => scope.metrics)
      .filter((metric) => metric.descriptor.name === name)
      .flatMap((metric) =>
        metric.dataPoints.map(({ attributes, value }) => ({
          attributes,
          value: typeof value === 'number' ? value : value.count,
        })),
      );
  }

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    trace.setGlobalTracerProvider(
      new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter: spans })] }),
    );
    metrics.setGlobalMeterProvider(meterProvider);
  });

  beforeEach(() => {
    spans.reset();
  });

  afterAll(async () => {
    await meterProvider.shutdown();
    trace.disable();
    metrics.disable();
    context.disable();
  });

  it('inSpan anida los spans y devuelve el resultado', async () => {
    const result = await inSpan('padre', {}, () =>
      inSpan('hijo', { a: 1 }, () => Promise.resolve(42)),
    );

    const [child, parent] = spans.getFinishedSpans();
    expect(result).toBe(42);
    expect(child).toMatchObject({ name: 'hijo', attributes: { a: 1 } });
    expect(child?.parentSpanContext?.spanId).toBe(parent?.spanContext().spanId);
  });

  it('inSpan marca el error y lo relanza', async () => {
    await expect(inSpan('falla', {}, () => Promise.reject(new Error('boom')))).rejects.toThrow(
      'boom',
    );

    const [span] = spans.getFinishedSpans();
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    expect(span?.events[0]?.name).toBe('exception');
  });

  it('runJob mide las ejecuciones correctas y las fallidas', async () => {
    await runJob('prueba', () => Promise.resolve());
    await expect(runJob('prueba', () => Promise.reject(new Error('boom')))).rejects.toThrow();

    expect(await pointsOf('gesto.job.duration')).toEqual([
      { attributes: { 'job.name': 'prueba', 'job.outcome': 'ok' }, value: 1 },
      { attributes: { 'job.name': 'prueba', 'job.outcome': 'error' }, value: 1 },
    ]);
    expect(spans.getFinishedSpans().map((span) => span.name)).toEqual(['job prueba', 'job prueba']);
  });

  it('el bus cuenta cada evento y los oyentes que fallan', async () => {
    const bus = new InProcessEventBus();
    bus.subscribe('ItemAdded', () => Promise.reject(new Error('boom')));
    const occurredAt = new Date(0);
    await bus.publish([
      { type: 'ItemAdded', occurredAt },
      { type: 'ItemAdded', occurredAt },
      { type: 'SinOyentes', occurredAt },
    ]);

    expect(await pointsOf('gesto.domain_events')).toEqual([
      { attributes: { 'event.type': 'ItemAdded' }, value: 2 },
      { attributes: { 'event.type': 'SinOyentes' }, value: 1 },
    ]);
    const [span, ...others] = spans.getFinishedSpans();
    expect(span?.name).toBe('domain_event ItemAdded');
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    expect(others).toHaveLength(1);
  });
});
