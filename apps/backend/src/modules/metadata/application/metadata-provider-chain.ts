import { ExternalServiceUnavailableError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { GameCandidate, MetadataProviderId } from '../domain/game-metadata.js';
import type { GameQuery } from '../domain/game-query.js';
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
 * pasa al siguiente, para no gastar la cuota del respaldo. Las fichas se piden siempre al
 * proveedor del que salió el candidato. Solo entran los proveedores configurados.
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

  async search(
    query: GameQuery,
  ): Promise<Result<ChainSearchResult, ExternalServiceUnavailableError>> {
    let failure: ExternalServiceUnavailableError | null = null;
    for (const provider of this.providers) {
      const found = await provider.search(query);
      if (found.ok) return ok({ provider: provider.id, items: found.value });
      failure = found.error;
    }
    return err(failure ?? new ExternalServiceUnavailableError('metadata'));
  }

  /** Proveedor con ese id, si está en la cadena. */
  provider(id: MetadataProviderId): MetadataProvider | undefined {
    return this.providers.find((provider) => provider.id === id);
  }
}

export const METADATA_PROVIDER_CHAIN = Symbol('MetadataProviderChain');
