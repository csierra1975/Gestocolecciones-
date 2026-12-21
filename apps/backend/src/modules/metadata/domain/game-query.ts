import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { GAME_TAG_MAX_LENGTH, GAME_TAGS_MAX, TAGGED_SEARCH_POOL, uniqueTags } from './game-tags.js';

export const GAME_QUERY_MIN_LENGTH = 2;
export const GAME_QUERY_MAX_LENGTH = 100;
export const GAME_QUERY_DEFAULT_LIMIT = 10;
export const GAME_QUERY_MAX_LIMIT = 20;

export interface GameQueryInput {
  readonly text: string;
  /** Plataforma del catálogo (id interno) para acotar la búsqueda. */
  readonly platformId?: string | undefined;
  readonly limit?: number | undefined;
  /**
   * Etiquetas que debe tener el juego (géneros, temas, modos, perspectivas o palabras clave
   * de IGDB) para desambiguar entre resultados con el mismo nombre.
   */
  readonly tags?: readonly string[] | undefined;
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
    readonly tags: readonly string[] = [],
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
    const tags = uniqueTags(input.tags ?? []);
    if (tags.length > GAME_TAGS_MAX || tags.some((tag) => tag.length > GAME_TAG_MAX_LENGTH)) {
      return err(new ValidationError([{ path: 'tags', code: 'metadata.query_tags' }]));
    }
    return ok(new GameQuery(text, input.platformId ?? null, limit, tags));
  }

  /**
   * Candidatos que hay que pedir al proveedor: `limit`, o un margen mayor si luego se filtra
   * por etiquetas (el filtro se aplica después, sobre lo que devuelve).
   */
  get providerLimit(): number {
    return this.tags.length > 0 ? Math.max(this.limit, TAGGED_SEARCH_POOL) : this.limit;
  }

  /**
   * Clave estable para cachear lo que responde el proveedor (no distingue mayúsculas). No
   * incluye las etiquetas: el filtro se aplica después, así que cambiar de etiquetas reutiliza
   * la misma respuesta.
   */
  get cacheKey(): string {
    return [this.text.toLowerCase(), this.platformId ?? '*', String(this.providerLimit)].join('|');
  }
}
