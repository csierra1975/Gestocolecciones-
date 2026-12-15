import { catalogDataOf } from '../domain/game-metadata.js';
import type { MetadataProviderChain } from './metadata-provider-chain.js';
import type { RefreshableCatalog } from './ports/refreshable-catalog.js';

export interface RefreshCatalogEntriesOptions {
  /** Días tras los que una ficha se vuelve a pedir al proveedor. */
  readonly maxAgeDays: number;
  /** Fichas por pasada: acota la cuota del proveedor que gasta cada ejecución (ADR 028). */
  readonly batchSize: number;
}

export interface RefreshSummary {
  readonly refreshed: number;
  /** El proveedor ya no tiene la obra: se conservan los datos y se anota la consulta. */
  readonly missing: number;
  /** Sin referencia en ningún proveedor configurado: se dejan como están. */
  readonly skipped: number;
  /** Su proveedor dejó de responder en esta pasada: se reintentan en la siguiente. */
  readonly deferred: number;
}

/**
 * Pasada de refresco de las fichas compartidas: pide las más antiguas, de una en una, al
 * primer proveedor de la cadena con el que la ficha tenga referencia (los límites y el circuit
 * breaker de cada proveedor siguen aplicando) y guarda lo nuevo. Si un proveedor falla, no se
 * le vuelve a llamar en esta pasada para no gastar cuota contra un servicio caído.
 */
export class RefreshCatalogEntries {
  constructor(
    private readonly catalog: RefreshableCatalog,
    private readonly providers: MetadataProviderChain,
    private readonly options: RefreshCatalogEntriesOptions,
  ) {}

  async execute(): Promise<RefreshSummary> {
    const stale = await this.catalog.listStale(this.options.maxAgeDays, this.options.batchSize);
    let refreshed = 0;
    let missing = 0;
    let skipped = 0;
    let deferred = 0;
    const down = new Set<string>();
    for (const entry of stale) {
      const ref = this.providers.ids
        .map((id) => entry.refs.find((candidate) => candidate.provider === id))
        .find((candidate) => candidate !== undefined);
      const provider = ref && this.providers.provider(ref.provider);
      if (!ref || !provider) {
        skipped++;
        continue;
      }
      if (down.has(provider.id)) {
        deferred++;
        continue;
      }
      const found = await provider.getDetails(ref.externalId);
      if (!found.ok) {
        down.add(provider.id);
        deferred++;
        continue;
      }
      const game = found.value;
      await this.catalog.refresh(
        entry.id,
        game
          ? {
              provider: game.provider,
              title: game.title,
              url: game.sourceUrl,
              data: catalogDataOf(game),
            }
          : null,
      );
      if (game) refreshed++;
      else missing++;
    }
    return { refreshed, missing, skipped, deferred };
  }
}
