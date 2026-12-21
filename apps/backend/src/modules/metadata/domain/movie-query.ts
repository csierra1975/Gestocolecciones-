import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import {
  GAME_QUERY_DEFAULT_LIMIT,
  GAME_QUERY_MAX_LENGTH,
  GAME_QUERY_MAX_LIMIT,
  GAME_QUERY_MIN_LENGTH,
} from './game-query.js';

export interface MovieQueryInput {
  readonly text: string;
  /** Año de estreno para distinguir remakes y homónimas. */
  readonly year?: number | undefined;
  readonly limit?: number | undefined;
}

const MIN_YEAR = 1870;
const MAX_YEAR = 2200;

/**
 * Búsqueda de películas en un proveedor de metadatos. Mismas cotas que la de juegos: texto
 * normalizado (espacios) y acotado para no gastar cuota en consultas vacías o desmesuradas.
 */
export class MovieQuery {
  private constructor(
    readonly text: string,
    readonly year: number | null,
    readonly limit: number,
  ) {}

  static create(input: MovieQueryInput): Result<MovieQuery, ValidationError> {
    const text = input.text.replace(/\s+/g, ' ').trim();
    if (text.length < GAME_QUERY_MIN_LENGTH || text.length > GAME_QUERY_MAX_LENGTH) {
      return err(new ValidationError([{ path: 'text', code: 'metadata.query_length' }]));
    }
    const limit = input.limit ?? GAME_QUERY_DEFAULT_LIMIT;
    if (!Number.isInteger(limit) || limit < 1 || limit > GAME_QUERY_MAX_LIMIT) {
      return err(new ValidationError([{ path: 'limit', code: 'metadata.query_limit' }]));
    }
    const year = input.year ?? null;
    if (year !== null && (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR)) {
      return err(new ValidationError([{ path: 'year', code: 'metadata.query_year' }]));
    }
    return ok(new MovieQuery(text, year, limit));
  }

  /** Clave estable para cachear el resultado (no distingue mayúsculas). */
  get cacheKey(): string {
    return ['movie', this.text.toLowerCase(), String(this.year ?? '*'), String(this.limit)].join(
      '|',
    );
  }
}
