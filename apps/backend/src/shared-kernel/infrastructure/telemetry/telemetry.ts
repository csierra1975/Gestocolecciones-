import {
  metrics,
  SpanStatusCode,
  trace,
  type Attributes,
  type Meter,
  type Span,
} from '@opentelemetry/api';

/** Nombre con el que aparecen en Grafana las métricas y trazas propias de la app. */
export const TELEMETRY_SCOPE = 'gestocolecciones';

const JOB_DURATION_BUCKETS_SECONDS = [0.01, 0.05, 0.1, 0.5, 1, 5, 10, 30, 60, 300];

/**
 * Medidor para las métricas propias (ADR 078). Pídelo al construir el adaptador, no al cargar
 * el módulo: así vale el proveedor registrado en ese momento. Sin OpenTelemetry es un no-op.
 */
export function appMeter(): Meter {
  return metrics.getMeter(TELEMETRY_SCOPE);
}

/** Marca el span como fallido con la excepción. */
export function recordSpanError(span: Span, error: unknown): void {
  span.recordException(error instanceof Error ? error : String(error));
  span.setStatus({ code: SpanStatusCode.ERROR });
}

/**
 * Ejecuta `work` dentro de un span propio: las consultas, llamadas y logs que haga cuelgan de
 * él. Un error lo marca como fallido y se relanza. Los atributos no llevan datos personales.
 */
export function inSpan<T>(
  name: string,
  attributes: Attributes,
  work: (span: Span) => Promise<T>,
): Promise<T> {
  return trace.getTracer(TELEMETRY_SCOPE).startActiveSpan(name, { attributes }, async (span) => {
    try {
      return await work(span);
    } catch (error) {
      recordSpanError(span, error);
      throw error;
    } finally {
      span.end();
    }
  });
}

/**
 * Ejecuta una tarea en segundo plano con su propia traza y mide cuánto tarda y si falla
 * (`gesto.job.duration`; el número de ejecuciones es la cuenta del histograma).
 */
export async function runJob<T>(name: string, work: () => Promise<T>): Promise<T> {
  const duration = appMeter().createHistogram('gesto.job.duration', {
    description: 'Duración de las tareas en segundo plano',
    unit: 's',
    advice: { explicitBucketBoundaries: JOB_DURATION_BUCKETS_SECONDS },
  });
  const start = performance.now();
  let outcome = 'error';
  try {
    const result = await inSpan(`job ${name}`, { 'job.name': name }, work);
    outcome = 'ok';
    return result;
  } finally {
    duration.record((performance.now() - start) / 1000, {
      'job.name': name,
      'job.outcome': outcome,
    });
  }
}
