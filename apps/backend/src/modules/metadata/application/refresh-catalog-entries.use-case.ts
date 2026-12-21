import type { ExternalServiceUnavailableError } from '../../../shared-kernel/domain/domain-error.js';
import { ok, type Result } from '../../../shared-kernel/domain/result.js';
import { catalogDataOf } from '../domain/game-metadata.js';
import { movieCatalogDataOf } from '../domain/movie-metadata.js';
import type { MetadataProvider } from './ports/metadata-provider.js';
import type { MovieMetadataProvider } from './ports/movie-metadata-provider.js';
import type { CatalogSnapshot, RefreshableCatalog } from './ports/refreshable-catalog.js';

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
 * Proveedor visto por el refresco: da lo que sabe hoy de una obra en el formato de la ficha
 * compartida, sea un juego, una película o lo que venga.
 */
export interface RefreshSource {
  readonly id: string;
  snapshot(
    externalId: string,
  ): Promise<Result<CatalogSnapshot | null, ExternalServiceUnavailableError>>;
}

/** Proveedor de juegos (IGDB, RAWG) como fuente del refresco. */
export function gameRefreshSource(provider: MetadataProvider): RefreshSource {
  return {
    id: provider.id,
    snapshot: async (externalId) => {
      const found = await provider.getDetails(externalId);
      if (!found.ok) return found;
      const game = found.value;
      return ok(
        game
          ? {
              provider: game.provider,
              title: game.title,
              url: game.sourceUrl,
              data: catalogDataOf(game),
            }
          : null,
      );
    },
  };
}

/** Proveedor de películas (TMDB) como fuente del refresco. */
export function movieRefreshSource(provider: MovieMetadataProvider): RefreshSource {
  return {
    id: provider.id,
    snapshot: async (externalId) => {
      const found = await provider.getDetails(externalId);
      if (!found.ok) return found;
      const movie = found.value;
      return ok(
        movie
          ? {
              provider: movie.provider,
              title: movie.title,
              url: movie.sourceUrl,
              data: movieCatalogDataOf(movie),
            }
          : null,
      );
    },
  };
}

/**
 * Pasada de refresco de las fichas compartidas: pide las más antiguas, de una en una, a la
 * primera fuente (en orden de preferencia) con la que la ficha tenga referencia (los límites y
 * el circuit breaker de cada proveedor siguen aplicando) y guarda lo nuevo. Si un proveedor
 * falla, no se le vuelve a llamar en esta pasada para no gastar cuota contra un servicio caído.
 */
export class RefreshCatalogEntries {
  constructor(
    private readonly catalog: RefreshableCatalog,
    private readonly sources: readonly RefreshSource[],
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
      const match = this.sources
        .map((source) => ({
          source,
          ref: entry.refs.find((candidate) => candidate.provider === source.id),
        }))
        .find((candidate) => candidate.ref !== undefined);
      if (!match?.ref) {
        skipped++;
        continue;
      }
      const { source, ref } = match;
      if (down.has(source.id)) {
        deferred++;
        continue;
      }
      const found = await source.snapshot(ref.externalId);
      if (!found.ok) {
        down.add(source.id);
        deferred++;
        continue;
      }
      await this.catalog.refresh(entry.id, found.value);
      if (found.value) refreshed++;
      else missing++;
    }
    return { refreshed, missing, skipped, deferred };
  }
}
