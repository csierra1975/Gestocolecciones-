import type { LocalMovieCatalog } from '../application/ports/local-movie-catalog.js';
import {
  toMovieCandidate,
  type MovieCandidate,
  type MovieDetails,
} from '../domain/movie-metadata.js';

/** Catálogo local de películas en memoria: busca por título exacto (sin mayúsculas). */
export class FakeLocalMovieCatalog implements LocalMovieCatalog {
  constructor(private readonly movies: readonly MovieDetails[] = []) {}

  search(title: string, year: number | null, limit: number): Promise<readonly MovieCandidate[]> {
    const wanted = title.toLowerCase();
    return Promise.resolve(
      this.movies
        .filter((movie) => movie.title.toLowerCase() === wanted)
        .filter((movie) => year === null || movie.releaseYear === year)
        .slice(0, limit)
        .map(toMovieCandidate),
    );
  }

  details(provider: string, externalId: string): Promise<MovieDetails | null> {
    return Promise.resolve(
      this.movies.find((m) => m.provider === provider && m.externalId === externalId) ?? null,
    );
  }
}
