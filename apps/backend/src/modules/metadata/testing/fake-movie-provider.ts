import { ExternalServiceUnavailableError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { MovieMetadataProvider } from '../application/ports/movie-metadata-provider.js';
import {
  toMovieCandidate,
  type MovieCandidate,
  type MovieDetails,
} from '../domain/movie-metadata.js';
import type { MovieQuery } from '../domain/movie-query.js';
import { MOVIE_FIXTURES } from './movie.fixtures.js';

/**
 * Proveedor de películas en memoria para tests y e2e: busca por subcadena del título (sin
 * mayúsculas) y filtra por año. `failing = true` simula que el servicio está caído.
 */
export class FakeMovieProvider implements MovieMetadataProvider {
  failing = false;
  /** Llamadas recibidas, para comprobar que el catálogo local evita gastar cuota. */
  readonly calls: string[] = [];

  constructor(
    private readonly movies: readonly MovieDetails[] = MOVIE_FIXTURES,
    readonly id = 'fake-movies',
  ) {}

  search(
    query: MovieQuery,
  ): Promise<Result<readonly MovieCandidate[], ExternalServiceUnavailableError>> {
    this.calls.push(`search:${query.cacheKey}`);
    if (this.failing) return Promise.resolve(err(new ExternalServiceUnavailableError(this.id)));
    const text = query.text.toLowerCase();
    const found = this.movies
      .filter((movie) => movie.title.toLowerCase().includes(text))
      .filter((movie) => query.year === null || movie.releaseYear === query.year)
      .slice(0, query.limit)
      .map((movie) => toMovieCandidate({ ...movie, provider: this.id }));
    return Promise.resolve(ok(found));
  }

  getDetails(
    externalId: string,
  ): Promise<Result<MovieDetails | null, ExternalServiceUnavailableError>> {
    this.calls.push(`details:${externalId}`);
    if (this.failing) return Promise.resolve(err(new ExternalServiceUnavailableError(this.id)));
    const movie = this.movies.find((candidate) => candidate.externalId === externalId);
    return Promise.resolve(ok(movie ? { ...movie, provider: this.id } : null));
  }
}
