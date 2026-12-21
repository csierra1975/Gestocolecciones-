import { Logger } from '@nestjs/common';
import type { Clock } from '../../../../shared-kernel/application/ports/clock.js';
import { ExternalServiceUnavailableError } from '../../../../shared-kernel/domain/domain-error.js';
import { err, type Result } from '../../../../shared-kernel/domain/result.js';
import type {
  MetadataProvider,
  ProviderCandidate,
  ProviderQuery,
} from '../../application/ports/metadata-provider.js';
import type { GameCandidate, GameDetails } from '../../domain/game-metadata.js';
import type { GameQuery } from '../../domain/game-query.js';

export interface CircuitBreakerOptions {
  /** Fallos seguidos que abren el circuito. */
  readonly failureThreshold: number;
  /** Tiempo con el circuito abierto antes de dejar pasar una petición de prueba. */
  readonly openMs: number;
}

type CircuitState = 'closed' | 'open' | 'half-open';

/**
 * Circuit breaker: tras varios fallos seguidos deja de llamar al proveedor durante un
 * tiempo y responde al momento con `metadata.circuit_open`, para no castigar a un servicio
 * caído ni hacer esperar a los usuarios. Luego deja pasar una petición de prueba.
 */
export class CircuitBreakerMetadataProvider<
  Q extends ProviderQuery = GameQuery,
  C extends ProviderCandidate = GameCandidate,
  D extends ProviderCandidate = GameDetails,
> implements MetadataProvider<Q, C, D> {
  private state: CircuitState = 'closed';
  private failures = 0;
  private openedAt = 0;
  private readonly logger = new Logger('MetadataCircuitBreaker');

  constructor(
    private readonly inner: MetadataProvider<Q, C, D>,
    private readonly clock: Clock,
    private readonly options: CircuitBreakerOptions,
  ) {}

  get id(): string {
    return this.inner.id;
  }

  get currentState(): CircuitState {
    return this.state;
  }

  search(query: Q): Promise<Result<readonly C[], ExternalServiceUnavailableError>> {
    return this.guarded(() => this.inner.search(query));
  }

  getDetails(externalId: string): Promise<Result<D | null, ExternalServiceUnavailableError>> {
    return this.guarded(() => this.inner.getDetails(externalId));
  }

  private async guarded<T>(
    call: () => Promise<Result<T, ExternalServiceUnavailableError>>,
  ): Promise<Result<T, ExternalServiceUnavailableError>> {
    const now = this.clock.now().getTime();
    if (this.state === 'open') {
      if (now - this.openedAt < this.options.openMs) return this.rejected();
      this.state = 'half-open';
    } else if (this.state === 'half-open') {
      // Ya hay una petición de prueba en curso.
      return this.rejected();
    }

    const result = await call();
    if (result.ok) {
      this.state = 'closed';
      this.failures = 0;
    } else if (result.error.code !== 'metadata.rate_limited') {
      this.failures++;
      if (this.state === 'half-open' || this.failures >= this.options.failureThreshold) {
        this.logger.warn(`Circuito abierto para ${this.id}`);
        this.state = 'open';
        this.openedAt = this.clock.now().getTime();
      }
    } else if (this.state === 'half-open') {
      this.state = 'closed';
    }
    return result;
  }

  private rejected(): Promise<Result<never, ExternalServiceUnavailableError>> {
    return Promise.resolve(
      err(new ExternalServiceUnavailableError(this.id, 'metadata.circuit_open')),
    );
  }
}
