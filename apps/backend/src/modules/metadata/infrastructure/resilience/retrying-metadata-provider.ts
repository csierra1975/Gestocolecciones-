import type { ExternalServiceUnavailableError } from '../../../../shared-kernel/domain/domain-error.js';
import type { Result } from '../../../../shared-kernel/domain/result.js';
import type {
  MetadataProvider,
  ProviderCandidate,
  ProviderQuery,
} from '../../application/ports/metadata-provider.js';
import type { GameCandidate, GameDetails } from '../../domain/game-metadata.js';
import type { GameQuery } from '../../domain/game-query.js';
import { realSleep, type Sleep } from './rate-limited-metadata-provider.js';

/** Códigos que no tiene sentido reintentar enseguida. */
const NOT_RETRYABLE = new Set(['metadata.rate_limited', 'metadata.circuit_open']);

/**
 * Reintenta los fallos transitorios con espera creciente (`backoffMs[i]` antes del intento
 * i + 1). Las búsquedas son idempotentes, así que reintentar es seguro.
 */
export class RetryingMetadataProvider<
  Q extends ProviderQuery = GameQuery,
  C extends ProviderCandidate = GameCandidate,
  D extends ProviderCandidate = GameDetails,
> implements MetadataProvider<Q, C, D> {
  constructor(
    private readonly inner: MetadataProvider<Q, C, D>,
    private readonly backoffMs: readonly number[],
    private readonly sleep: Sleep = realSleep,
  ) {}

  get id(): string {
    return this.inner.id;
  }

  search(query: Q): Promise<Result<readonly C[], ExternalServiceUnavailableError>> {
    return this.withRetries(() => this.inner.search(query));
  }

  getDetails(externalId: string): Promise<Result<D | null, ExternalServiceUnavailableError>> {
    return this.withRetries(() => this.inner.getDetails(externalId));
  }

  private async withRetries<T>(
    call: () => Promise<Result<T, ExternalServiceUnavailableError>>,
  ): Promise<Result<T, ExternalServiceUnavailableError>> {
    let result = await call();
    for (const delay of this.backoffMs) {
      if (result.ok || NOT_RETRYABLE.has(result.error.code)) return result;
      await this.sleep(delay);
      result = await call();
    }
    return result;
  }
}
