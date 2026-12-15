import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import { CatalogEntry } from '../domain/catalog-entry.js';
import type { CatalogEntryRepository } from './ports/catalog-entry-repository.js';

export interface ImportCatalogEntryCommand {
  readonly typeId: string;
  readonly kind: string;
  readonly provider: string;
  readonly externalId: string;
  /** Página de la obra en el proveedor (atribución, ADR 028). */
  readonly url: string | null;
  readonly title: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/**
 * Devuelve la ficha compartida de una obra de un proveedor, creándola la primera vez que
 * alguien la da de alta. Varios ítems de distintos usuarios apuntan a la misma ficha.
 */
export class ImportCatalogEntry {
  constructor(
    private readonly entries: CatalogEntryRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(command: ImportCatalogEntryCommand): Promise<CatalogEntry> {
    const existing = await this.entries.findByExternalRef(command.provider, command.externalId);
    if (existing) return existing;
    return this.entries.insertOrGetExisting(
      CatalogEntry.restore({
        id: this.ids.next(),
        typeId: command.typeId,
        kind: command.kind,
        title: command.title,
        data: command.data,
        externalRefs: [
          { provider: command.provider, externalId: command.externalId, url: command.url },
        ],
        fetchedAt: this.clock.now(),
      }),
    );
  }
}
