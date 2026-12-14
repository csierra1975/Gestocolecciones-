import type { ExternalServiceUnavailableError } from '../../../../shared-kernel/domain/domain-error.js';
import type { Result } from '../../../../shared-kernel/domain/result.js';
import type { GameCandidate, GameDetails, MetadataProviderId } from '../../domain/game-metadata.js';
import type { GameQuery } from '../../domain/game-query.js';

/**
 * Proveedor externo de metadatos de juegos (IGDB, RAWG...). Todos cumplen el mismo contrato
 * (`testing/metadata-provider.contract.ts`): «sin resultados» es una lista vacía o `null`,
 * nunca un error, y cualquier fallo del servicio es `ExternalServiceUnavailableError`.
 * Caché, límites de peticiones y circuit breaker se añaden como decoradores (ADR 006).
 */
export interface MetadataProvider {
  readonly id: MetadataProviderId;
  /** Como máximo `query.limit` candidatos, del más al menos relevante. */
  search(
    query: GameQuery,
  ): Promise<Result<readonly GameCandidate[], ExternalServiceUnavailableError>>;
  /** Ficha por id del proveedor; `null` si no existe. */
  getDetails(
    externalId: string,
  ): Promise<Result<GameDetails | null, ExternalServiceUnavailableError>>;
}

export const METADATA_PROVIDER = Symbol('MetadataProvider');
