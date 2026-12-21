import type { RateLimiter } from '../../../../shared-kernel/application/ports/rate-limiter.js';
import { ExternalServiceUnavailableError } from '../../../../shared-kernel/domain/domain-error.js';
import { err, type Result } from '../../../../shared-kernel/domain/result.js';
import type {
  MetadataProvider,
  ProviderCandidate,
  ProviderQuery,
} from '../../application/ports/metadata-provider.js';
import type { GameCandidate, GameDetails } from '../../domain/game-metadata.js';
import type { GameQuery } from '../../domain/game-query.js';

export interface OutboundRateLimit {
  /** Peticiones por ventana, compartidas entre réplicas (Redis). */
  readonly limit: number;
  readonly windowMs: number;
  /** Peticiones simultáneas como máximo en este proceso. */
  readonly maxConcurrent: number;
  /** Cuánto se espera como mucho a que haya hueco antes de rendirse. */
  readonly maxWaitMs: number;
}

export type Sleep = (ms: number) => Promise<void>;
export const realSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Respeta los límites del proveedor (IGDB: 4 por segundo y 8 abiertas). Si no hay hueco,
 * espera a la siguiente ventana; pasado `maxWaitMs` responde como servicio no disponible
 * en vez de dejar colgada la petición del usuario.
 */
export class RateLimitedMetadataProvider<
  Q extends ProviderQuery = GameQuery,
  C extends ProviderCandidate = GameCandidate,
  D extends ProviderCandidate = GameDetails,
> implements MetadataProvider<Q, C, D> {
  private active = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(
    private readonly inner: MetadataProvider<Q, C, D>,
    private readonly limiter: RateLimiter,
    private readonly rule: OutboundRateLimit,
    private readonly sleep: Sleep = realSleep,
  ) {}

  get id(): string {
    return this.inner.id;
  }

  search(query: Q): Promise<Result<readonly C[], ExternalServiceUnavailableError>> {
    return this.throttled(() => this.inner.search(query));
  }

  getDetails(externalId: string): Promise<Result<D | null, ExternalServiceUnavailableError>> {
    return this.throttled(() => this.inner.getDetails(externalId));
  }

  private async throttled<T>(
    call: () => Promise<Result<T, ExternalServiceUnavailableError>>,
  ): Promise<Result<T, ExternalServiceUnavailableError>> {
    await this.acquireSlot();
    try {
      let waited = 0;
      for (;;) {
        const decision = await this.limiter.hit(
          `outbound:${this.id}`,
          this.rule.limit,
          this.rule.windowMs,
        );
        if (decision.allowed) return await call();
        const wait = Math.max(decision.retryAfterMs, 1);
        if (waited + wait > this.rule.maxWaitMs) {
          return err(new ExternalServiceUnavailableError(this.id, 'metadata.rate_limited'));
        }
        await this.sleep(wait);
        waited += wait;
      }
    } finally {
      this.releaseSlot();
    }
  }

  private acquireSlot(): Promise<void> {
    if (this.active < this.rule.maxConcurrent) {
      this.active++;
      return Promise.resolve();
    }
    return new Promise((resolve) => this.waiting.push(resolve));
  }

  private releaseSlot(): void {
    const next = this.waiting.shift();
    // El hueco pasa directamente al siguiente en cola.
    if (next) next();
    else this.active--;
  }
}
