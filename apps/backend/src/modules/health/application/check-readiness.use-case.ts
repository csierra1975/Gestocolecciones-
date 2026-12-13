import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import { ReadinessReport, type ComponentHealth } from '../domain/readiness-report.js';
import type { HealthIndicator } from './ports/health-indicator.js';

export const DEFAULT_CHECK_TIMEOUT_MS = 2_000;

/**
 * Caso de uso (query): comprueba en paralelo todas las dependencias, cada una con un
 * tiempo máximo, y devuelve el informe. Nunca lanza: un fallo es un componente "down".
 */
export class CheckReadiness {
  constructor(
    private readonly indicators: readonly HealthIndicator[],
    private readonly clock: Clock,
    private readonly timeoutMs: number = DEFAULT_CHECK_TIMEOUT_MS,
  ) {}

  async execute(): Promise<ReadinessReport> {
    const components = await Promise.all(this.indicators.map((indicator) => this.run(indicator)));
    return ReadinessReport.create(this.clock.now(), components);
  }

  private async run(indicator: HealthIndicator): Promise<ComponentHealth> {
    const startedAt = this.clock.now().getTime();
    try {
      await withTimeout(indicator.check(), this.timeoutMs);
      return { name: indicator.name, status: 'up', latencyMs: this.elapsedSince(startedAt) };
    } catch {
      return { name: indicator.name, status: 'down', latencyMs: this.elapsedSince(startedAt) };
    }
  }

  private elapsedSince(startedAt: number): number {
    return Math.max(0, this.clock.now().getTime() - startedAt);
  }
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timeout after ${timeoutMs} ms`)), timeoutMs);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
