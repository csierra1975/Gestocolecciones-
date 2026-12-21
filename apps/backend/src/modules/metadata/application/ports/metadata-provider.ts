import type { ExternalServiceUnavailableError } from '../../../../shared-kernel/domain/domain-error.js';
import type { Result } from '../../../../shared-kernel/domain/result.js';
import type { GameCandidate, GameDetails, MetadataProviderId } from '../../domain/game-metadata.js';
import type { GameQuery } from '../../domain/game-query.js';

/** Consulta a un proveedor: lo mínimo que necesitan los decoradores (caché y límites). */
export interface ProviderQuery {
  readonly limit: number;
  /** Clave estable para cachear el resultado. */
  readonly cacheKey: string;
}

/** Lo mínimo de un candidato: el proveedor del que sale. */
export interface ProviderCandidate {
  readonly provider: MetadataProviderId;
  readonly externalId: string;
}

/**
 * Proveedor externo de metadatos de obras: juegos (IGDB, RAWG), películas (TMDB)... Todos
 * cumplen el mismo contrato (`testing/metadata-provider.contract.ts`): «sin resultados» es una
 * lista vacía o `null`, nunca un error, y cualquier fallo del servicio es
 * `ExternalServiceUnavailableError`. Caché, límites de peticiones y circuit breaker se añaden
 * como decoradores (ADR 006), los mismos para cualquier tipo de obra.
 */
export interface MetadataProvider<
  Q extends ProviderQuery = GameQuery,
  C extends ProviderCandidate = GameCandidate,
  D extends ProviderCandidate = GameDetails,
> {
  readonly id: MetadataProviderId;
  /**
   * Como máximo `query.providerLimit` candidatos (o `query.limit` si la consulta no lo tiene),
   * del más al menos relevante.
   */
  search(query: Q): Promise<Result<readonly C[], ExternalServiceUnavailableError>>;
  /** Ficha por id del proveedor; `null` si no existe. */
  getDetails(externalId: string): Promise<Result<D | null, ExternalServiceUnavailableError>>;
}
