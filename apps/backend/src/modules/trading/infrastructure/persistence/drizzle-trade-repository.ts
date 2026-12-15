import { and, desc, eq, or, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { Cursor, Page, TradeRepository } from '../../application/ports/trade-repository.js';
import { Trade, type TradeStatus } from '../../domain/trade.js';
import { trades, type TradeRow } from './trading.schema.js';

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
}

function toTrade(row: TradeRow): Trade {
  return Trade.restore({ ...row, status: row.status as TradeStatus });
}
