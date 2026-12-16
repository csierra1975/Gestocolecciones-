import type { MarketSnapshotRepository } from '../application/ports/valuation-ports.js';
import type { MarketSnapshot } from '../domain/value-history.js';

/** Fake en memoria del puerto MarketSnapshotRepository. */
export class InMemoryMarketSnapshotRepository implements MarketSnapshotRepository {
  private rows: MarketSnapshot[] = [];

  replaceWeek(takenAt: Date, snapshots: readonly MarketSnapshot[]): Promise<void> {
    this.rows = [
      ...this.rows.filter((r) => r.takenAt.getTime() !== takenAt.getTime()),
      ...snapshots.map((s) => ({ ...s, sources: { ...s.sources } })),
    ];
    return Promise.resolve();
  }

  history(
    catalogEntryIds: readonly string[],
    currency: string,
    since: Date,
  ): Promise<MarketSnapshot[]> {
    return Promise.resolve(
      this.rows
        .filter(
          (r) =>
            catalogEntryIds.includes(r.catalogEntryId) &&
            r.currency === currency &&
            r.takenAt.getTime() >= since.getTime(),
        )
        .sort(
          (a, b) =>
            a.takenAt.getTime() - b.takenAt.getTime() ||
            a.catalogEntryId.localeCompare(b.catalogEntryId) ||
            (a.platformId ?? '').localeCompare(b.platformId ?? ''),
        )
        .map((r) => ({ ...r, sources: { ...r.sources } })),
    );
  }
}
