import { ExternalServiceUnavailableError } from '../../../../shared-kernel/domain/domain-error.js';
import { err, type Result } from '../../../../shared-kernel/domain/result.js';
import type {
  MetadataProvider,
  ProviderCandidate,
  ProviderQuery,
} from '../../application/ports/metadata-provider.js';
import type { GameCandidate, GameDetails } from '../../domain/game-metadata.js';
import type { GameQuery } from '../../domain/game-query.js';

export const UNCONFIGURED_PROVIDER_ID = 'none';

/**
 * Proveedor cuando no hay credenciales (ADR 028): responde siempre `metadata.not_configured`
 * para que la interfaz ofrezca solo el alta manual.
 */
export class UnconfiguredMetadataProvider<
  Q extends ProviderQuery = GameQuery,
  C extends ProviderCandidate = GameCandidate,
  D extends ProviderCandidate = GameDetails,
> implements MetadataProvider<Q, C, D> {
  readonly id = UNCONFIGURED_PROVIDER_ID;

  search(): Promise<Result<readonly C[], ExternalServiceUnavailableError>> {
    return Promise.resolve(err(this.error()));
  }

  getDetails(): Promise<Result<D | null, ExternalServiceUnavailableError>> {
    return Promise.resolve(err(this.error()));
  }

  private error(): ExternalServiceUnavailableError {
    return new ExternalServiceUnavailableError('metadata', 'metadata.not_configured');
  }
}
