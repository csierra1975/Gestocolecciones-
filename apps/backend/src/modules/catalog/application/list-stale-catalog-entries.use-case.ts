import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { CatalogEntry } from '../domain/catalog-entry.js';
import type { CatalogEntryRepository } from './ports/catalog-entry-repository.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ListStaleCatalogEntriesQuery {
  /** Antigüedad a partir de la cual una ficha se vuelve a consultar. */
  readonly maxAgeDays: number;
  readonly limit: number;
}

/** Fichas con referencia externa que llevan más de `maxAgeDays` sin consultarse. */
export class ListStaleCatalogEntries {
  constructor(
    private readonly entries: CatalogEntryRepository,
    private readonly clock: Clock,
  ) {}

  execute(query: ListStaleCatalogEntriesQuery): Promise<CatalogEntry[]> {
    const before = new Date(this.clock.now().getTime() - query.maxAgeDays * DAY_MS);
    return this.entries.findStale(before, query.limit);
  }
}
