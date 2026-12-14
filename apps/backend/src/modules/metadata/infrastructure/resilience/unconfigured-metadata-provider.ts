import { ExternalServiceUnavailableError } from '../../../../shared-kernel/domain/domain-error.js';
import { err, type Result } from '../../../../shared-kernel/domain/result.js';
import type { MetadataProvider } from '../../application/ports/metadata-provider.js';
import type { GameCandidate, GameDetails } from '../../domain/game-metadata.js';

/**
 * Proveedor cuando no hay credenciales (ADR 028): responde siempre `metadata.not_configured`
 * para que la interfaz ofrezca solo el alta manual.
 */
export class UnconfiguredMetadataProvider implements MetadataProvider {
  readonly id = 'none';

  search(): Promise<Result<readonly GameCandidate[], ExternalServiceUnavailableError>> {
    return Promise.resolve(err(this.error()));
  }

  getDetails(): Promise<Result<GameDetails | null, ExternalServiceUnavailableError>> {
    return Promise.resolve(err(this.error()));
  }

  private error(): ExternalServiceUnavailableError {
    return new ExternalServiceUnavailableError('metadata', 'metadata.not_configured');
  }
}
