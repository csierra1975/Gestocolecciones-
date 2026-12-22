import type { CatalogEntry, CatalogIdentifier } from '../../domain/catalog-entry.js';
import type { WorkSummary } from '../../domain/work-summary.js';

export interface TitleSearch {
  readonly typeId: string;
  /** Título ya normalizado con `normalizeTitle`. */
  readonly normalizedTitle: string;
  readonly minSimilarity: number;
  readonly limit: number;
}

export interface IdentifierSearch extends CatalogIdentifier {
  readonly typeId: string;
  readonly limit: number;
}

/** Fichas compartidas de obras (ADR 005). */
export interface CatalogEntryRepository {
  findById(id: string): Promise<CatalogEntry | null>;
  /** Resumen de las fichas que existen de entre `ids`, sin traer el resto de sus datos. */
  findSummaries(ids: readonly string[], facts: readonly string[]): Promise<WorkSummary[]>;
  findByExternalRef(provider: string, externalId: string): Promise<CatalogEntry | null>;
  /**
   * Fichas de un tipo cuyo título se parece al buscado (parecido por trigramas ≥
   * `minSimilarity`, ya normalizados), de la más parecida a la menos, como mucho `limit`.
   */
  searchByTitle(query: TitleSearch): Promise<CatalogEntry[]>;
  /** Fichas de un tipo con ese identificador exacto, por id. */
  findByIdentifier(query: IdentifierSearch): Promise<CatalogEntry[]>;
  /**
   * Guarda una ficha nueva. Si otra petición ya importó la misma obra (misma referencia
   * externa), no duplica: devuelve la existente.
   */
  insertOrGetExisting(entry: CatalogEntry): Promise<CatalogEntry>;
  /**
   * Fichas con referencia externa consultadas antes de `before` (o nunca), de la más antigua
   * a la más reciente, como mucho `limit`.
   */
  findStale(before: Date, limit: number): Promise<CatalogEntry[]>;
  /** Actualiza título, datos, URL de sus referencias y fecha de consulta de una ficha. */
  update(entry: CatalogEntry): Promise<void>;
}

export const CATALOG_ENTRY_REPOSITORY = Symbol('CatalogEntryRepository');
