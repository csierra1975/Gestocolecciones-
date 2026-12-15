import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';

export const GAME_QUERY_MIN_LENGTH = 2;
export const GAME_QUERY_MAX_LENGTH = 100;
export const GAME_QUERY_DEFAULT_LIMIT = 10;
export const GAME_QUERY_MAX_LIMIT = 20;

export interface GameQueryInput {
  readonly text: string;
  /** Plataforma del catálogo (id interno) para acotar la búsqueda. */
  readonly platformId?: string | undefined;
  readonly limit?: number | undefined;
}

/**
 * Búsqueda de juegos en un proveedor de metadatos. El texto se normaliza (espacios) y se
 * acota para no lanzar consultas vacías o desmesuradas contra servicios con cuota.
 */
export class GameQuery {
  private constructor(
    readonly text: string,
    readonly platformId: string | null,
    readonly limit: number,
  ) {}

  static create(input: GameQueryInput): Result<GameQuery, ValidationError> {
    const text = input.text.replace(/\s+/g, ' ').trim();
    if (text.length < GAME_QUERY_MIN_LENGTH || text.length > GAME_QUERY_MAX_LENGTH) {
      return err(new ValidationError([{ path: 'text', code: 'metadata.query_length' }]));
    }
    const limit = input.limit ?? GAME_QUERY_DEFAULT_LIMIT;
    if (!Number.isInteger(limit) || limit < 1 || limit > GAME_QUERY_MAX_LIMIT) {
      return err(new ValidationError([{ path: 'limit', code: 'metadata.query_limit' }]));
    }
    return ok(new GameQuery(text, input.platformId ?? null, limit));
  }

  /** Clave estable para cachear el resultado (no distingue mayúsculas). */
  get cacheKey(): string {
    return [this.text.toLowerCase(), this.platformId ?? '*', String(this.limit)].join('|');
  }
}
