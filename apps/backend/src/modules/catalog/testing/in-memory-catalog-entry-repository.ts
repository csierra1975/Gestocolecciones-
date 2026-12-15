import type { CatalogEntryRepository } from '../application/ports/catalog-entry-repository.js';
import type { CatalogEntry } from '../domain/catalog-entry.js';

/** Fichas en memoria para tests de casos de uso y e2e. */
export class InMemoryCatalogEntryRepository implements CatalogEntryRepository {
  readonly entries = new Map<string, CatalogEntry>();

  findById(id: string): Promise<CatalogEntry | null> {
    return Promise.resolve(this.entries.get(id) ?? null);
  }

  findByExternalRef(provider: string, externalId: string): Promise<CatalogEntry | null> {
    const found = [...this.entries.values()].find(
      (entry) => entry.referenceFor(provider)?.externalId === externalId,
    );
    return Promise.resolve(found ?? null);
  }

  async insertOrGetExisting(entry: CatalogEntry): Promise<CatalogEntry> {
    for (const ref of entry.externalRefs) {
      const existing = await this.findByExternalRef(ref.provider, ref.externalId);
      if (existing) return existing;
    }
    this.entries.set(entry.id, entry);
    return entry;
  }

  findStale(before: Date, limit: number): Promise<CatalogEntry[]> {
    const stale = [...this.entries.values()]
      .filter((entry) => entry.externalRefs.length > 0)
      .filter((entry) => entry.fetchedAt === null || entry.fetchedAt < before)
      .sort((a, b) => (a.fetchedAt?.getTime() ?? 0) - (b.fetchedAt?.getTime() ?? 0));
    return Promise.resolve(stale.slice(0, limit));
  }

  update(entry: CatalogEntry): Promise<void> {
    if (this.entries.has(entry.id)) this.entries.set(entry.id, entry);
    return Promise.resolve();
  }
}
