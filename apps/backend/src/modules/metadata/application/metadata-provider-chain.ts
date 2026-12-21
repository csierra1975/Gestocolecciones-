import { ExternalServiceUnavailableError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { GameCandidate, MetadataProviderId } from '../domain/game-metadata.js';
import type { GameQuery } from '../domain/game-query.js';
import { filterByTags } from '../domain/game-tags.js';
import type { MetadataProvider } from './ports/metadata-provider.js';

export interface ChainSearchResult {
  /** Proveedor que respondió: la interfaz lo cita (ADR 028). */
  readonly provider: MetadataProviderId;
  readonly items: readonly GameCandidate[];
}

/**
 * Chain of Responsibility de proveedores de metadatos (ADR 006): IGDB primero y RAWG de
 * respaldo. Cada búsqueda la atiende el primero que responde; si uno falla (caído, sin
 * cuota o circuito abierto) pasa al siguiente. «Sin resultados» es una respuesta válida y no
 * pasa al siguiente, para no gastar la cuota del respaldo, salvo que se filtre por etiquetas:
 * cada proveedor etiqueta a su manera, así que si con ellas no queda ningún juego se prueba el
 * siguiente (ADR 080). Las fichas se piden siempre al proveedor del que salió el candidato.
 * Solo entran los proveedores configurados.
 */
export class MetadataProviderChain {
  private readonly providers: readonly MetadataProvider[];

  constructor(providers: readonly MetadataProvider[]) {
    if (providers.length === 0) throw new Error('La cadena necesita al menos un proveedor');
    this.providers = providers;
  }

  /** Ids de los proveedores, en orden de consulta. */
  get ids(): readonly MetadataProviderId[] {
    return this.providers.map((provider) => provider.id);
  }

  /** Candidatos que tienen todas las etiquetas de la consulta, hasta `query.limit`. */
  async search(
    query: GameQuery,
  ): Promise<Result<ChainSearchResult, ExternalServiceUnavailableError>> {
    let failure: ExternalServiceUnavailableError | null = null;
    let empty: ChainSearchResult | null = null;
    for (const provider of this.providers) {
      const found = await provider.search(query);
      if (!found.ok) {
        failure = found.error;
        continue;
      }
      const items = filterByTags(found.value, query.tags, query.limit);
      const result = { provider: provider.id, items };
      if (items.length > 0 || query.tags.length === 0) return ok(result);
      empty ??= result;
    }
    // Alguno respondió, aunque sin juegos con esas etiquetas: no es un fallo del servicio.
    if (empty) return ok(empty);
    return err(failure ?? new ExternalServiceUnavailableError('metadata'));
  }

  /** Proveedor con ese id, si está en la cadena. */
  provider(id: MetadataProviderId): MetadataProvider | undefined {
    return this.providers.find((provider) => provider.id === id);
  }
}

export const METADATA_PROVIDER_CHAIN = Symbol('MetadataProviderChain');
