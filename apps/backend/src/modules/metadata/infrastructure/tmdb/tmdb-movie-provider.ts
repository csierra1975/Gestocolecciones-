import { Logger } from '@nestjs/common';
import type { ZodType } from 'zod';
import { ExternalServiceUnavailableError } from '../../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../../shared-kernel/domain/result.js';
import type { WorkProvider } from '../../application/ports/work-provider.js';
import type { ProviderWork, ProviderWorkDetails } from '../../domain/work-metadata.js';
import type { WorkQuery } from '../../domain/work-query.js';
import type { HttpFetch } from '../http/allowlisted-fetch.js';
import {
  tmdbMovieDetailsSchema,
  tmdbSearchResponseSchema,
  type TmdbMovieDetails,
  type TmdbSearchMovie,
} from './tmdb.schemas.js';

export const TMDB_PROVIDER_ID = 'tmdb';
export const TMDB_API_URL = 'https://api.themoviedb.org/3';
export const TMDB_HOSTS = ['api.themoviedb.org'] as const;
export const TMDB_IMAGE_HOSTS = ['image.tmdb.org'] as const;
const SITE_URL = 'https://www.themoviedb.org/movie';
const IMAGE_URL = 'https://image.tmdb.org/t/p/w342';
/** Actores del reparto principal que se guardan en la ficha. */
const MAX_CAST = 10;

export interface TmdbOptions {
  /** «API Read Access Token» de TMDB (va en la cabecera Authorization, nunca en la URL). */
  readonly accessToken: string;
  /** Idioma de títulos y sinopsis (`es-ES`). */
  readonly language: string;
  readonly timeoutMs: number;
}

/**
 * Adaptador de TMDB para películas (ADR 070), con el contrato común de obra (ADR 084). Peticiones GET con el token en la cabecera,
 * respuestas validadas con Zod y textos en el idioma configurado. Los pósteres se enlazan a
 * su CDN, sin copiarlos. Excluye el contenido para adultos.
 */
export class TmdbMovieProvider implements WorkProvider {
  readonly id = TMDB_PROVIDER_ID;
  private readonly logger = new Logger('TmdbMovieProvider');

  constructor(
    private readonly http: HttpFetch,
    private readonly options: TmdbOptions,
  ) {}

  async search(
    query: WorkQuery,
  ): Promise<Result<readonly ProviderWork[], ExternalServiceUnavailableError>> {
    const params = new URLSearchParams({
      query: query.text,
      include_adult: 'false',
      page: '1',
    });
    const year = query.filters['year'];
    if (typeof year === 'number') params.set('year', String(year));
    const found = await this.get('search/movie', params, tmdbSearchResponseSchema);
    if (!found.ok) return found;
    const movies = found.value?.results ?? [];
    return ok(movies.slice(0, query.limit).map((movie) => this.toCandidate(movie)));
  }

  async getDetails(
    externalId: string,
  ): Promise<Result<ProviderWorkDetails | null, ExternalServiceUnavailableError>> {
    // Los ids de TMDB son enteros: cualquier otra cosa no existe (y no llega a la URL).
    if (!/^\d{1,12}$/.test(externalId)) return ok(null);
    const found = await this.get(
      `movie/${externalId}`,
      new URLSearchParams({ append_to_response: 'credits' }),
      tmdbMovieDetailsSchema,
    );
    if (!found.ok) return found;
    return ok(found.value ? this.toDetails(found.value) : null);
  }

  /** `null` si TMDB responde 404 (la película no existe). */
  private async get<T>(
    path: string,
    params: URLSearchParams,
    schema: ZodType<T>,
  ): Promise<Result<T | null, ExternalServiceUnavailableError>> {
    params.set('language', this.options.language);
    try {
      const response = await this.http(`${TMDB_API_URL}/${path}?${params.toString()}`, {
        method: 'GET',
        headers: {
          accept: 'application/json',
          authorization: `Bearer ${this.options.accessToken}`,
        },
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
      if (response.status === 404) return ok(null);
      if (!response.ok) {
        this.logger.warn(`TMDB respondió ${String(response.status)}`);
        return err(
          new ExternalServiceUnavailableError(
            this.id,
            response.status === 429 ? 'metadata.rate_limited' : undefined,
          ),
        );
      }
      const parsed = schema.safeParse(await response.json());
      if (!parsed.success) {
        this.logger.warn('Respuesta de TMDB inesperada');
        return err(new ExternalServiceUnavailableError(this.id));
      }
      return ok(parsed.data);
    } catch (error) {
      this.logger.warn(`TMDB no disponible: ${error instanceof Error ? error.name : 'error'}`);
      return err(new ExternalServiceUnavailableError(this.id));
    }
  }

  private toCandidate(movie: TmdbSearchMovie): ProviderWork {
    const releaseDate = isoDate(movie.release_date);
    const originalTitle = movie.original_title?.trim() || null;
    return {
      provider: this.id,
      externalId: String(movie.id),
      title: movie.title,
      releaseYear: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
      coverUrl: posterUrl(movie.poster_path),
      sourceUrl: `${SITE_URL}/${String(movie.id)}`,
      facts: { originalTitle: originalTitle === movie.title ? null : originalTitle },
    };
  }

  private toDetails(movie: TmdbMovieDetails): ProviderWorkDetails {
    const cast = [...(movie.credits?.cast ?? [])]
      .sort((a, b) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER))
      .slice(0, MAX_CAST)
      .map((person) => person.name);
    const directors = (movie.credits?.crew ?? [])
      .filter((person) => person.job === 'Director')
      .map((person) => person.name);
    const candidate = this.toCandidate(movie);
    return {
      ...candidate,
      summary: movie.overview?.trim() || null,
      releaseDate: isoDate(movie.release_date),
      facts: {
        ...candidate.facts,
        runtimeMinutes: movie.runtime && movie.runtime > 0 ? movie.runtime : null,
        genres: unique((movie.genres ?? []).map((genre) => genre.name)),
        directors: unique(directors),
        cast: unique(cast),
      },
    };
  }
}

function isoDate(value: string | null | undefined): string | null {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

/** Ruta de imagen de TMDB (`/abc123.jpg`) a URL de su CDN; cualquier otra cosa se descarta. */
function posterUrl(path: string | null | undefined): string | null {
  return path && /^\/[\w-]+\.(jpg|jpeg|png|webp)$/i.test(path) ? `${IMAGE_URL}${path}` : null;
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}
