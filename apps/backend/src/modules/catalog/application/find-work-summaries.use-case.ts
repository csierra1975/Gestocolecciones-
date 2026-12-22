import type { WorkSummary } from '../domain/work-summary.js';
import type { CatalogEntryRepository } from './ports/catalog-entry-repository.js';

/** Portada, año y proveedor de varias fichas a la vez, por su id (para listados). */
export class FindWorkSummaries {
  constructor(private readonly entries: CatalogEntryRepository) {}

  async execute(query: {
    ids: readonly string[];
    /** Datos propios del tipo que se quieren, por clave (`setName`). */
    facts?: readonly string[];
  }): Promise<ReadonlyMap<string, WorkSummary>> {
    const ids = [...new Set(query.ids)];
    if (ids.length === 0) return new Map();
    const works = await this.entries.findSummaries(ids, query.facts ?? []);
    return new Map(works.map((work) => [work.id, work]));
  }
}
