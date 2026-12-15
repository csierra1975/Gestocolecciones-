import { and, count, desc, eq, inArray, or, sql, sum, type SQL } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type {
  Cursor,
  Page,
  ReputationSummary,
  TradeRepository,
} from '../../application/ports/trade-repository.js';
import { TradeReview } from '../../domain/trade-review.js';
import { Trade, type TradeStatus } from '../../domain/trade.js';
import { tradeReviews, trades, type TradeRow } from './trading.schema.js';

export class DrizzleTradeRepository implements TradeRepository {
  constructor(private readonly db: Database) {}

  async findById(id: string): Promise<Trade | null> {
    const [row] = await this.db.select().from(trades).where(eq(trades.id, id)).limit(1);
    return row ? toTrade(row) : null;
  }

  async insert(trade: Trade): Promise<void> {
    await this.db.insert(trades).values(trade.toProps());
  }

  async update(trade: Trade): Promise<boolean> {
    // Id, personas, ítems y fecha de alta no cambian: no se escriben.
    const p = trade.toProps();
    const updated = await this.db
      .update(trades)
      .set({
        receiverCollectionId: p.receiverCollectionId,
        status: p.status,
        proposerConfirmed: p.proposerConfirmed,
        receiverConfirmed: p.receiverConfirmed,
        version: p.version,
        updatedAt: p.updatedAt,
      })
      .where(and(eq(trades.id, p.id), eq(trades.version, p.version - 1)))
      .returning({ id: trades.id });
    return updated.length === 1;
  }

  async hasOpenFor(offeredItemId: string, requestedItemId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: trades.id })
      .from(trades)
      .where(
        and(
          eq(trades.offeredItemId, offeredItemId),
          eq(trades.requestedItemId, requestedItemId),
          sql`${trades.status} in ('proposed', 'accepted')`,
        ),
      )
      .limit(1);
    return row !== undefined;
  }

  async page(
    userId: string,
    filter: { status?: TradeStatus | undefined },
    limit: number,
    after?: Cursor,
  ): Promise<Page<Trade>> {
    const conditions: SQL[] = [
      or(eq(trades.proposerId, userId), eq(trades.receiverId, userId)) as SQL,
    ];
    if (filter.status) conditions.push(eq(trades.status, filter.status));
    if (after) {
      conditions.push(
        sql`(${trades.updatedAt}, ${trades.id}) < (${new Date(after.value)}, ${after.id})`,
      );
    }
    const rows = await this.db
      .select()
      .from(trades)
      .where(and(...conditions))
      .orderBy(desc(trades.updatedAt), desc(trades.id))
      .limit(limit + 1);
    const items = rows.slice(0, limit).map(toTrade);
    const last = rows.length > limit ? rows[limit - 1] : undefined;
    return { items, next: last ? { value: last.updatedAt.toISOString(), id: last.id } : null };
  }

  async insertReview(review: TradeReview): Promise<boolean> {
    const inserted = await this.db
      .insert(tradeReviews)
      .values(review.toProps())
      .onConflictDoNothing()
      .returning({ tradeId: tradeReviews.tradeId });
    return inserted.length === 1;
  }

  async reviewsBy(
    reviewerId: string,
    tradeIds: readonly string[],
  ): Promise<readonly TradeReview[]> {
    if (tradeIds.length === 0) return [];
    const rows = await this.db
      .select()
      .from(tradeReviews)
      .where(
        and(eq(tradeReviews.reviewerId, reviewerId), inArray(tradeReviews.tradeId, [...tradeIds])),
      );
    return rows.map((row) => TradeReview.restore(row));
  }

  async reputationOf(userId: string): Promise<ReputationSummary> {
    const [completed] = await this.db
      .select({ n: count() })
      .from(trades)
      .where(
        and(
          eq(trades.status, 'completed'),
          or(eq(trades.proposerId, userId), eq(trades.receiverId, userId)),
        ),
      );
    const [received] = await this.db
      .select({ n: count(), total: sum(tradeReviews.rating) })
      .from(tradeReviews)
      .where(eq(tradeReviews.revieweeId, userId));
    return {
      completedTrades: completed?.n ?? 0,
      reviewCount: received?.n ?? 0,
      ratingSum: Number(received?.total ?? 0),
    };
  }
}

function toTrade(row: TradeRow): Trade {
  return Trade.restore({ ...row, status: row.status as TradeStatus });
}
