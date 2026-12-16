import type { GetCatalogEntry } from '../../catalog/index.js';
import type { Catalog } from '../application/ports/catalog.js';

/** Fichas del catálogo, a través del caso de uso que exporta catalog. */
export class CatalogEntries implements Catalog {
  constructor(private readonly getEntry: GetCatalogEntry) {}

  async exists(entryId: string): Promise<boolean> {
    return (await this.getEntry.execute({ entryId })).ok;
  }
}
