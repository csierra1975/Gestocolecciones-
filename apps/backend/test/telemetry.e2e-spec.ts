import { context, trace } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import {
  TracerProvider,
  InMemorySpanExporter,
  SimpleSpanProcessor,
} from '@opentelemetry/sdk-trace';
import { CORRELATION_ID_SPAN_ATTRIBUTE } from '../src/bootstrap/create-app.js';
import { createTestApp, type TestApp } from './support/test-app.js';

/**
 * Sin el hook de OpenTelemetry (`--import`) no hay instrumentación HTTP: aquí se simula el
 * span de servidor envolviendo la petición, para comprobar que la app lo enlaza con el id de
 * correlación y le pone la ruta.
 */
describe('Telemetría (e2e)', () => {
  const exporter = new InMemorySpanExporter();
  const provider = new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter })] });
  const contextManager = new AsyncLocalStorageContextManager().enable();
  let t: TestApp;

  beforeAll(async () => {
    context.setGlobalContextManager(contextManager);
    trace.setGlobalTracerProvider(provider);
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.app.close();
    trace.disable();
    context.disable();
  });

  it('el span de la petición lleva el id de correlación y la ruta', async () => {
    const span = provider.getTracer('test').startSpan('POST');
    // inject() es perezoso: hay que esperarlo dentro del contexto para que la petición corra en él.
    const response = await context.with(
      trace.setSpan(context.active(), span),
      async () =>
        await t.app.inject({
          method: 'POST',
          url: '/api/v1/auth/login',
          headers: { 'x-request-id': 'corr-123' },
          payload: {},
        }),
    );
    span.end();
    await provider.forceFlush();

    const [finished] = exporter.getFinishedSpans();
    expect(response.headers['x-request-id']).toBe('corr-123');
    expect(finished?.attributes).toMatchObject({
      [CORRELATION_ID_SPAN_ATTRIBUTE]: 'corr-123',
      'http.route': '/api/v1/auth/login',
    });
    expect(finished?.name).toBe('POST /api/v1/auth/login');
  });
});
