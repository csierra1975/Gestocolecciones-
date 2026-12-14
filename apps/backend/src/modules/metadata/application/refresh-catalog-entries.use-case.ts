import { catalogDataOf } from '../domain/game-metadata.js';
import type { MetadataProvider } from './ports/metadata-provider.js';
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
  /** Sin referencia en este proveedor: se dejan para otro. */
  readonly skipped: number;
  /** El proveedor dejó de responder y la pasada se cortó; se reintentan en la siguiente. */
  readonly interrupted: boolean;
}

/**
 * Pasada de refresco de las fichas compartidas: pide al proveedor las más antiguas, de una
 * en una (los límites y el circuit breaker del proveedor siguen aplicando) y guarda lo nuevo.
 * Si el proveedor falla se corta la pasada para no gastar cuota contra un servicio caído.
 */
export class RefreshCatalogEntries {
  constructor(
    private readonly catalog: RefreshableCatalog,
    private readonly provider: MetadataProvider,
    private readonly options: RefreshCatalogEntriesOptions,
  ) {}

  async execute(): Promise<RefreshSummary> {
    const stale = await this.catalog.listStale(this.options.maxAgeDays, this.options.batchSize);
    let refreshed = 0;
    let missing = 0;
    let skipped = 0;
    for (const entry of stale) {
      const ref = entry.refs.find((candidate) => candidate.provider === this.provider.id);
      if (!ref) {
        skipped++;
        continue;
      }
      const found = await this.provider.getDetails(ref.externalId);
      if (!found.ok) return { refreshed, missing, skipped, interrupted: true };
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
    return { refreshed, missing, skipped, interrupted: false };
  }
}
