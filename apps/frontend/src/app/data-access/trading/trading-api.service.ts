import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { Trade } from '../api/generated/models/trade';
import type { Reputation } from '../api/generated/models/reputation';
import type { TradePage } from '../api/generated/models/trade-page';
import { TradingService } from '../api/generated/services/trading.service';

export type { Reputation, Trade, TradePage };
export type TradeStatus = Trade['status'];
export type TradeAction = Trade['actions'][number];
export const TRADES_PAGE_SIZE = 20;
export const TRADE_MESSAGE_MAX_LENGTH = 500;
export const TRADE_REVIEW_COMMENT_MAX_LENGTH = 500;

/** Intercambios sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class TradingApi {
  private readonly trading = inject(TradingService);

  list(status?: TradeStatus, cursor?: string): Observable<TradePage> {
    return this.trading.listTrades({
      limit: TRADES_PAGE_SIZE,
      ...(status ? { status } : {}),
      ...(cursor ? { cursor } : {}),
    });
  }

  propose(body: {
    offeredItemId: string;
    requestedItemId: string;
    targetCollectionId: string;
    message?: string;
  }): Observable<Trade> {
    return this.trading.proposeTrade({ body });
  }

  /** Aplica una transición con la versión que la persona ha visto (bloqueo optimista). */
  act(trade: Trade, action: TradeAction, targetCollectionId?: string): Observable<Trade> {
    const id = trade.id;
    const expectedVersion = trade.version;
    switch (action) {
      case 'accept':
        return this.trading.acceptTrade({
          id,
          body: { targetCollectionId: targetCollectionId ?? '', expectedVersion },
        });
      case 'reject':
        return this.trading.rejectTrade({ id, body: { expectedVersion } });
      case 'cancel':
        return this.trading.cancelTrade({ id, body: { expectedVersion } });
      case 'confirm':
        return this.trading.confirmTrade({ id, body: { expectedVersion } });
    }
  }

  review(trade: Trade, rating: number, comment: string): Observable<Trade> {
    return this.trading.reviewTrade({
      id: trade.id,
      body: { rating, ...(comment ? { comment } : {}) },
    });
  }

  reputation(handle: string): Observable<Reputation> {
    return this.trading.getReputation({ handle });
  }
}
