import { and, asc, eq, gte, inArray, sql } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { MarketSnapshotRepository } from '../../application/ports/valuation-ports.js';
import type { MarketSnapshot } from '../../domain/value-history.js';
import { marketPriceSnapshots } from './valuation.schema.js';

const INSERT_BATCH = 1000;

export class DrizzleMarketSnapshotRepository implements MarketSnapshotRepository {
  constructor(private readonly db: Database) {}

  async replaceWeek(takenAt: Date, snapshots: readonly MarketSnapshot[]): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.delete(marketPriceSnapshots).where(eq(marketPriceSnapshots.takenAt, takenAt));
      for (let i = 0; i < snapshots.length; i += INSERT_BATCH) {
        await tx.insert(marketPriceSnapshots).values(
          snapshots.slice(i, i + INSERT_BATCH).map((s) => ({
            catalogEntryId: s.catalogEntryId,
            platformId: s.platformId,
            currency: s.currency,
            valueMinor: s.valueMinor,
            sampleSize: s.sampleSize,
            communityCount: s.sources.community,
            boardCount: s.sources.board,
            takenAt,
          })),
        );
      }
    });
  }

  async history(
    catalogEntryIds: readonly string[],
    currency: string,
    since: Date,
  ): Promise<MarketSnapshot[]> {
    if (catalogEntryIds.length === 0) return [];
    const rows = await this.db
      .select()
      .from(marketPriceSnapshots)
      .where(
        and(
          inArray(marketPriceSnapshots.catalogEntryId, [...catalogEntryIds]),
          eq(marketPriceSnapshots.currency, currency),
          gte(marketPriceSnapshots.takenAt, since),
        ),
      )
      .orderBy(
        asc(marketPriceSnapshots.takenAt),
        asc(marketPriceSnapshots.catalogEntryId),
        sql`${marketPriceSnapshots.platformId} asc nulls first`,
      );
    return rows.map((r) => ({
      catalogEntryId: r.catalogEntryId,
      platformId: r.platformId,
      currency: r.currency,
      valueMinor: r.valueMinor,
      sampleSize: r.sampleSize,
      sources: { community: r.communityCount, board: r.boardCount },
      takenAt: r.takenAt,
    }));
  }
}
