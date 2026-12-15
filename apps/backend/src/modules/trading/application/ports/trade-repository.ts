import type { Trade, TradeStatus } from '../../domain/trade.js';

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
}

export const TRADE_REPOSITORY = Symbol('TradeRepository');
