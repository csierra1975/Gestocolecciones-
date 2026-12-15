import type { TradeReview } from '../../domain/trade-review.js';
import type { Trade, TradeStatus } from '../../domain/trade.js';

/** Lo público de cómo intercambia una persona. */
export interface ReputationSummary {
  readonly completedTrades: number;
  readonly reviewCount: number;
  readonly ratingSum: number;
}

export interface Cursor {
  /** Fecha ISO de la última actualización del último intercambio de la página. */
  readonly value: string;
  readonly id: string;
}

export interface Page<T> {
  readonly items: readonly T[];
  readonly next: Cursor | null;
}

/** Puerto de persistencia de intercambios. */
export interface TradeRepository {
  findById(id: string): Promise<Trade | null>;
  insert(trade: Trade): Promise<void>;
  /** Guarda solo si la versión almacenada es la anterior (bloqueo optimista). */
  update(trade: Trade): Promise<boolean>;
  /** Si ya hay un intercambio sin cerrar (propuesto o aceptado) entre esos dos ítems. */
  hasOpenFor(offeredItemId: string, requestedItemId: string): Promise<boolean>;
  /** Intercambios en los que participa la persona, del más reciente al más antiguo. */
  page(
    userId: string,
    filter: { status?: TradeStatus | undefined },
    limit: number,
    after?: Cursor,
  ): Promise<Page<Trade>>;
  /** Guarda la valoración; false si esa persona ya había valorado ese intercambio. */
  insertReview(review: TradeReview): Promise<boolean>;
  /** Las valoraciones que `reviewerId` ha hecho en esos intercambios. */
  reviewsBy(reviewerId: string, tradeIds: readonly string[]): Promise<readonly TradeReview[]>;
  /** Intercambios completados y valoraciones recibidas por la persona. */
  reputationOf(userId: string): Promise<ReputationSummary>;
}

export const TRADE_REPOSITORY = Symbol('TradeRepository');
