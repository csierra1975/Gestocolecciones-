import type { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { ok, type Result } from '../../../shared-kernel/domain/result.js';
import { searchText, type SearchTextInput } from './search-text.js';

/** Filtros de una búsqueda de obras, por clave, ya validados contra la definición del tipo. */
export type WorkFilters = Readonly<Record<string, unknown>>;

export interface WorkQueryInput extends SearchTextInput {
  readonly typeId: string;
  readonly filters?: WorkFilters | undefined;
}

/** Búsqueda de obras de un tipo de colección en un proveedor de metadatos (ADR 084). */
export class WorkQuery {
  private constructor(
    readonly typeId: string,
    readonly text: string,
    readonly filters: WorkFilters,
    readonly limit: number,
  ) {}

  static create(input: WorkQueryInput): Result<WorkQuery, ValidationError> {
    const search = searchText(input);
    if (!search.ok) return search;
    const { text, limit } = search.value;
    return ok(new WorkQuery(input.typeId, text, input.filters ?? {}, limit));
  }

  /** Clave estable para cachear el resultado (no distingue mayúsculas ni orden de filtros). */
  get cacheKey(): string {
    const filters = Object.entries(this.filters).sort(([a], [b]) => (a < b ? -1 : 1));
    return [
      this.typeId,
      this.text.toLowerCase(),
      filters.length > 0 ? JSON.stringify(filters) : '*',
      String(this.limit),
    ].join('|');
  }
}
