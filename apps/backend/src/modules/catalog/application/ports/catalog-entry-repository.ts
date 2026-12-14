import type { CatalogEntry } from '../../domain/catalog-entry.js';

/** Fichas compartidas de obras (ADR 005). */
export interface CatalogEntryRepository {
  findById(id: string): Promise<CatalogEntry | null>;
  findByExternalRef(provider: string, externalId: string): Promise<CatalogEntry | null>;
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
