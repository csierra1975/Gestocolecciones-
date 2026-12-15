import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { CatalogEntrySnapshot } from '../domain/catalog-entry.js';
import type { CatalogEntryRepository } from './ports/catalog-entry-repository.js';

export interface RefreshCatalogEntryCommand {
  readonly entryId: string;
  /** Datos de hoy del proveedor; `null` si la obra ya no está en él. */
  readonly snapshot: CatalogEntrySnapshot | null;
}

/**
 * Guarda en la ficha compartida lo que el proveedor da hoy y anota la fecha de la consulta.
 * Lo que cada persona cambia en su ítem no está en la ficha, así que no se pisa (ADR 005).
 */
export class RefreshCatalogEntry {
  constructor(
    private readonly entries: CatalogEntryRepository,
    private readonly clock: Clock,
  ) {}

  async execute(command: RefreshCatalogEntryCommand): Promise<Result<void, NotFoundError>> {
    const entry = await this.entries.findById(command.entryId);
    if (!entry) return err(new NotFoundError('catalog_entry_not_found'));
    await this.entries.update(entry.refreshed(command.snapshot, this.clock.now()));
    return ok(undefined);
  }
}
