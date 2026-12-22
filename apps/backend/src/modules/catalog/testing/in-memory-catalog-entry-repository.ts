import type {
  CatalogEntryRepository,
  IdentifierSearch,
  TitleSearch,
} from '../application/ports/catalog-entry-repository.js';
import { titleSimilarity, type CatalogEntry } from '../domain/catalog-entry.js';
import { workSummary, type WorkSummary } from '../domain/work-summary.js';

/** Fichas en memoria para tests de casos de uso y e2e. */
export class InMemoryCatalogEntryRepository implements CatalogEntryRepository {
  readonly entries = new Map<string, CatalogEntry>();

  findById(id: string): Promise<CatalogEntry | null> {
    return Promise.resolve(this.entries.get(id) ?? null);
  }

  findSummaries(ids: readonly string[], facts: readonly string[]): Promise<WorkSummary[]> {
    return Promise.resolve(
      [...this.entries.values()]
        .filter((entry) => ids.includes(entry.id))
        .map((entry) =>
          workSummary({
            id: entry.id,
            coverUrl: entry.data['coverUrl'],
            releaseDate: entry.data['releaseDate'],
            releaseYear: entry.data['releaseYear'],
            provider: entry.externalRefs[0]?.provider ?? null,
            facts: Object.fromEntries(facts.map((key) => [key, entry.data[key]])),
          }),
        ),
    );
  }

  findByExternalRef(provider: string, externalId: string): Promise<CatalogEntry | null> {
    const found = [...this.entries.values()].find(
      (entry) => entry.referenceFor(provider)?.externalId === externalId,
    );
    return Promise.resolve(found ?? null);
  }

  searchByTitle(query: TitleSearch): Promise<CatalogEntry[]> {
    const found = [...this.entries.values()]
      .filter((entry) => entry.typeId === query.typeId)
      .map((entry) => ({ entry, score: titleSimilarity(entry.title, query.normalizedTitle) }))
      .filter(({ score }) => score >= query.minSimilarity)
      .sort((a, b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id))
      .slice(0, query.limit)
      .map(({ entry }) => entry);
    return Promise.resolve(found);
  }

  findByIdentifier(query: IdentifierSearch): Promise<CatalogEntry[]> {
    const wanted = `${query.scheme}:${query.value}`;
    const found = [...this.entries.values()]
      .filter((entry) => entry.typeId === query.typeId)
      .filter((entry) =>
        entry.identifiers.some(({ scheme, value }) => `${scheme}:${value}` === wanted),
      )
      .sort((a, b) => a.id.localeCompare(b.id));
    return Promise.resolve(found.slice(0, query.limit));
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
