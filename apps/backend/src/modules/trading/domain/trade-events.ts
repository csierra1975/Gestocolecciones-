import type { DomainEvent } from '../../../shared-kernel/domain/domain-event.js';

interface TradeEventBase extends DomainEvent {
  readonly tradeId: string;
  readonly proposerId: string;
  readonly receiverId: string;
}

export interface TradeProposed extends TradeEventBase {
  readonly type: 'TradeProposed';
}
export interface TradeAccepted extends TradeEventBase {
  readonly type: 'TradeAccepted';
}
export interface TradeRejected extends TradeEventBase {
  readonly type: 'TradeRejected';
}
export interface TradeCancelled extends TradeEventBase {
  readonly type: 'TradeCancelled';
  /** Quién canceló. */
  readonly byId: string;
}
/** Ambas personas confirmaron y los ítems cambiaron de manos: base de la reputación (#47). */
export interface TradeCompleted extends TradeEventBase {
  readonly type: 'TradeCompleted';
}

export type TradeEvent =
  TradeProposed | TradeAccepted | TradeRejected | TradeCancelled | TradeCompleted;
