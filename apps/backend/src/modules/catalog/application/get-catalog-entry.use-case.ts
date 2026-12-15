import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { CatalogEntry } from '../domain/catalog-entry.js';
import type { CatalogEntryRepository } from './ports/catalog-entry-repository.js';

/** Ficha compartida de una obra: datos del proveedor y su atribución (ADR 028). */
export class GetCatalogEntry {
  constructor(private readonly entries: CatalogEntryRepository) {}

  async execute(query: { entryId: string }): Promise<Result<CatalogEntry, NotFoundError>> {
    const entry = await this.entries.findById(query.entryId);
    return entry ? ok(entry) : err(new NotFoundError('catalog_entry_not_found'));
  }
}
