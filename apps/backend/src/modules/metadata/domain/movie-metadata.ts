import type { MetadataProviderId } from './game-metadata.js';

/** Tipo de colección de las películas (definición en el módulo type-system). */
export const MOVIES_TYPE_ID = 'movies';

/**
 * Candidato de una búsqueda de películas: lo justo para elegir la correcta (los remakes
 * comparten título, por eso va el año y el título original). `posterUrl` apunta a la CDN del
 * proveedor y `sourceUrl` a la página de la película, para la atribución (ADR 070).
 */
export interface MovieCandidate {
  readonly provider: MetadataProviderId;
  readonly externalId: string;
  readonly title: string;
  readonly originalTitle: string | null;
  readonly releaseYear: number | null;
  readonly posterUrl: string | null;
  readonly sourceUrl: string;
}

/** Ficha completa de una película en un proveedor: base para la `CatalogEntry` (ADR 005). */
export interface MovieDetails extends MovieCandidate {
  readonly summary: string | null;
  /** Fecha de estreno en formato ISO (`AAAA-MM-DD`), si se conoce. */
  readonly releaseDate: string | null;
  readonly runtimeMinutes: number | null;
  readonly genres: readonly string[];
  readonly directors: readonly string[];
  /** Reparto principal, en el orden de los créditos. */
  readonly cast: readonly string[];
}

/**
 * Datos de la ficha compartida del catálogo a partir de la ficha del proveedor. Usa las mismas
 * claves que las fichas de juegos donde significan lo mismo (`summary`, `releaseDate`,
 * `genres`, `coverUrl`), para que la ficha se muestre igual sea cual sea el tipo.
 */
export function movieCatalogDataOf(movie: MovieDetails): Record<string, unknown> {
  const { summary, releaseDate, genres, originalTitle, runtimeMinutes, directors, cast } = movie;
  return {
    summary,
    releaseDate,
    genres,
    coverUrl: movie.posterUrl,
    originalTitle,
    runtimeMinutes,
    directors,
    cast,
  };
}

export function toMovieCandidate(movie: MovieDetails): MovieCandidate {
  const { provider, externalId, title, originalTitle, releaseYear, posterUrl, sourceUrl } = movie;
  return { provider, externalId, title, originalTitle, releaseYear, posterUrl, sourceUrl };
}
