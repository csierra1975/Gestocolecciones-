import type {
  Cursor,
  Page,
  ReputationSummary,
  TradeRepository,
} from '../application/ports/trade-repository.js';
import { TradeReview } from '../domain/trade-review.js';
import { Trade, type TradeStatus } from '../domain/trade.js';

const iso = (date: Date) => date.toISOString();
const OPEN: readonly TradeStatus[] = ['proposed', 'accepted'];

/** Fake en memoria del puerto TradeRepository, con la misma semántica que el de PostgreSQL. */
export class InMemoryTradeRepository implements TradeRepository {
  private readonly rows = new Map<string, Trade>();
  private readonly reviews: TradeReview[] = [];

  findById(id: string): Promise<Trade | null> {
    const found = this.rows.get(id);
    return Promise.resolve(found ? Trade.restore(found.toProps()) : null);
  }

  insert(trade: Trade): Promise<void> {
    if (this.rows.has(trade.id))
      return Promise.reject(new Error(`Intercambio duplicado: ${trade.id}`));
    this.rows.set(trade.id, Trade.restore(trade.toProps()));
    return Promise.resolve();
  }

  update(trade: Trade): Promise<boolean> {
    const stored = this.rows.get(trade.id);
    if (!stored || stored.version !== trade.version - 1) return Promise.resolve(false);
    this.rows.set(trade.id, Trade.restore(trade.toProps()));
    return Promise.resolve(true);
  }

  hasOpenFor(offeredItemId: string, requestedItemId: string): Promise<boolean> {
    const found = [...this.rows.values()].some((t) => {
      const p = t.toProps();
      return (
        p.offeredItemId === offeredItemId &&
        p.requestedItemId === requestedItemId &&
        OPEN.includes(p.status)
      );
    });
    return Promise.resolve(found);
  }

  page(
    userId: string,
    filter: { status?: TradeStatus | undefined },
    limit: number,
    after?: Cursor,
  ): Promise<Page<Trade>> {
    const ordered = [...this.rows.values()]
      .map((t) => t.toProps())
      .filter((p) => p.proposerId === userId || p.receiverId === userId)
      .filter((p) => !filter.status || p.status === filter.status)
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime() || b.id.localeCompare(a.id))
      .filter(
        (p) =>
          !after ||
          iso(p.updatedAt) < after.value ||
          (iso(p.updatedAt) === after.value && p.id < after.id),
      );
    const items = ordered.slice(0, limit).map((p) => Trade.restore(p));
    const last = items.at(-1);
    const next =
      ordered.length > limit && last ? { value: iso(last.toProps().updatedAt), id: last.id } : null;
    return Promise.resolve({ items, next });
  }

  insertReview(review: TradeReview): Promise<boolean> {
    const p = review.toProps();
    if (
      this.reviews.some((r) => r.tradeId === p.tradeId && r.toProps().reviewerId === p.reviewerId)
    ) {
      return Promise.resolve(false);
    }
    this.reviews.push(TradeReview.restore(p));
    return Promise.resolve(true);
  }

  reviewsBy(reviewerId: string, tradeIds: readonly string[]): Promise<readonly TradeReview[]> {
    return Promise.resolve(
      this.reviews.filter(
        (r) => r.toProps().reviewerId === reviewerId && tradeIds.includes(r.tradeId),
      ),
    );
  }

  reputationOf(userId: string): Promise<ReputationSummary> {
    const completed = [...this.rows.values()].filter(
      (t) => t.status === 'completed' && (t.proposerId === userId || t.receiverId === userId),
    ).length;
    const received = this.reviews.map((r) => r.toProps()).filter((r) => r.revieweeId === userId);
    return Promise.resolve({
      completedTrades: completed,
      reviewCount: received.length,
      ratingSum: received.reduce((sum, r) => sum + r.rating, 0),
    });
  }
}
