import { normalizeTitle, type CatalogEntry } from '../domain/catalog-entry.js';
import type { CatalogEntryRepository, IdentifierSearch } from './ports/catalog-entry-repository.js';

/**
 * Parecido mínimo (trigramas, de 0 a 1) para dar una ficha por buena. Alto a propósito: un
 * falso positivo («Super Mario Galaxy» por «Super Mario Odyssey», 0,44) haría que no se
 * consultara al proveedor, que sí tiene el juego.
 */
export const CATALOG_TITLE_MIN_SIMILARITY = 0.6;

export interface SearchCatalogEntriesQuery {
  readonly typeId: string;
  readonly title: string;
  readonly limit: number;
}

/** Fichas compartidas ya guardadas cuyo título se parece al buscado (ADR 005). */
export class SearchCatalogEntries {
  constructor(private readonly entries: CatalogEntryRepository) {}

  async execute(query: SearchCatalogEntriesQuery): Promise<CatalogEntry[]> {
    const normalizedTitle = normalizeTitle(query.title);
    if (normalizedTitle.length < 2) return [];
    return this.entries.searchByTitle({
      typeId: query.typeId,
      normalizedTitle,
      minSimilarity: CATALOG_TITLE_MIN_SIMILARITY,
      limit: query.limit,
    });
  }
}

/** Ficha compartida de una obra por su id en un proveedor, si alguien ya la dio de alta. */
export class FindCatalogEntryByExternalRef {
  constructor(private readonly entries: CatalogEntryRepository) {}

  execute(query: { provider: string; externalId: string }): Promise<CatalogEntry | null> {
    return this.entries.findByExternalRef(query.provider, query.externalId);
  }
}

/** Fichas compartidas de un tipo con un identificador exacto (ISBN), si alguien ya las dio de alta. */
export class FindCatalogEntriesByIdentifier {
  constructor(private readonly entries: CatalogEntryRepository) {}

  execute(query: IdentifierSearch): Promise<CatalogEntry[]> {
    return this.entries.findByIdentifier(query);
  }
}
