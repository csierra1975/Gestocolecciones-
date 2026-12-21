import type { MovieCandidate, MovieDetails } from '../../domain/movie-metadata.js';

/**
 * Películas que ya están en nuestro catálogo compartido (alguien las dio de alta antes). Se
 * consultan antes que el proveedor externo para no gastar su cuota.
 */
export interface LocalMovieCatalog {
  /** Películas ya catalogadas cuyo título se parece mucho al buscado (y del año, si se da). */
  search(title: string, year: number | null, limit: number): Promise<readonly MovieCandidate[]>;
  /** La ficha ya catalogada de una película de un proveedor, si existe. */
  details(provider: string, externalId: string): Promise<MovieDetails | null>;
}

export const LOCAL_MOVIE_CATALOG = Symbol('LocalMovieCatalog');
