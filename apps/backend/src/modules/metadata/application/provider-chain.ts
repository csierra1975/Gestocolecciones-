import { ExternalServiceUnavailableError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { MetadataProviderId } from '../domain/game-metadata.js';
import type {
  MetadataProvider,
  ProviderCandidate,
  ProviderQuery,
} from './ports/metadata-provider.js';

export interface ChainSearchResult<C> {
  /** Proveedor que respondió: la interfaz lo cita (ADR 028). */
  readonly provider: MetadataProviderId;
  readonly items: readonly C[];
}

/**
 * Chain of Responsibility de proveedores de metadatos (ADR 006), en orden de preferencia. Cada
 * búsqueda la atiende el primero que responde; si uno falla (caído, sin cuota o circuito
 * abierto) pasa al siguiente. «Sin resultados» es una respuesta válida y no pasa al siguiente,
 * para no gastar la cuota del respaldo. Las fichas se piden siempre al proveedor del que salió
 * el candidato.
 */
export class ProviderChain<
  Q extends ProviderQuery,
  C extends ProviderCandidate,
  D extends ProviderCandidate,
> {
  private readonly providers: readonly MetadataProvider<Q, C, D>[];

  constructor(providers: readonly MetadataProvider<Q, C, D>[]) {
    if (providers.length === 0) throw new Error('La cadena necesita al menos un proveedor');
    this.providers = providers;
  }

  /** Ids de los proveedores, en orden de consulta. */
  get ids(): readonly MetadataProviderId[] {
    return this.providers.map((provider) => provider.id);
  }

  async search(query: Q): Promise<Result<ChainSearchResult<C>, ExternalServiceUnavailableError>> {
    let failure: ExternalServiceUnavailableError | null = null;
    let empty: ChainSearchResult<C> | null = null;
    for (const provider of this.providers) {
      const found = await provider.search(query);
      if (!found.ok) {
        failure = found.error;
        continue;
      }
      const { items, tryNextIfEmpty } = this.refine(found.value, query);
      const result = { provider: provider.id, items };
      if (items.length > 0 || !tryNextIfEmpty) return ok(result);
      empty ??= result;
    }
    // Alguno respondió, aunque sin nada que encaje: no es un fallo del servicio.
    if (empty) return ok(empty);
    return err(failure ?? new ExternalServiceUnavailableError('metadata'));
  }

  /** Proveedor con ese id, si está en la cadena. */
  provider(id: MetadataProviderId): MetadataProvider<Q, C, D> | undefined {
    return this.providers.find((provider) => provider.id === id);
  }

  /**
   * Qué hacer con lo que responde cada proveedor: los candidatos que valen y, si no queda
   * ninguno, si se prueba el siguiente.
   */
  protected refine(
    items: readonly C[],
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- lo usan las subclases
    query: Q,
  ): { readonly items: readonly C[]; readonly tryNextIfEmpty: boolean } {
    return { items, tryNextIfEmpty: false };
  }
}
