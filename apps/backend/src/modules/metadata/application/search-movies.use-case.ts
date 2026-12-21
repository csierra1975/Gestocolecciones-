import type {
  ExternalServiceUnavailableError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { MetadataProviderId } from '../domain/game-metadata.js';
import type { MovieCandidate } from '../domain/movie-metadata.js';
import { MovieQuery, type MovieQueryInput } from '../domain/movie-query.js';
import type { LocalMovieCatalog } from './ports/local-movie-catalog.js';
import type { MovieMetadataProvider } from './ports/movie-metadata-provider.js';

export interface SearchMoviesInput extends MovieQueryInput {
  /**
   * `false` (por defecto) busca primero en nuestro catálogo y solo pregunta al proveedor si
   * allí no hay nada; `true` va directo al proveedor («¿no está? buscar en TMDB»).
   */
  readonly skipCatalog?: boolean | undefined;
}

export interface MovieSearchResult {
  /** Proveedor que se cita (ADR 070): el de las fichas, salgan de donde salgan. */
  readonly provider: MetadataProviderId;
  /** `catalog`: películas que ya tiene alguien; `provider`: respuesta del proveedor. */
  readonly source: 'catalog' | 'provider';
  readonly items: readonly MovieCandidate[];
}

/**
 * Busca películas para el alta asistida: primero en el catálogo compartido (ADR 005), que no
 * gasta cuota, y si no hay nada parecido, en el proveedor (TMDB).
 */
export class SearchMovies {
  constructor(
    private readonly provider: MovieMetadataProvider,
    private readonly local: LocalMovieCatalog,
  ) {}

  async execute(
    input: SearchMoviesInput,
  ): Promise<Result<MovieSearchResult, ValidationError | ExternalServiceUnavailableError>> {
    const query = MovieQuery.create(input);
    if (!query.ok) return query;
    const { text, year, limit } = query.value;
    if (!input.skipCatalog) {
      const known = await this.local.search(text, year, limit);
      const first = known[0];
      if (first) return ok({ provider: first.provider, source: 'catalog', items: known });
    }
    const found = await this.provider.search(query.value);
    if (!found.ok) return found;
    return ok({ provider: this.provider.id, source: 'provider', items: found.value });
  }
}
