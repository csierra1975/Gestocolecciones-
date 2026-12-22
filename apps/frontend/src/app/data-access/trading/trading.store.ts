import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import { type Trade, type TradeAction, type TradeStatus, TradingApi } from './trading-api.service';

interface TradingState {
  /** `null` hasta la primera carga. */
  trades: Trade[] | null;
  cursor: string | null;
  /** Filtro por estado; `null` los enseña todos. */
  status: TradeStatus | null;
  loadingMore: boolean;
  /** Se cambia de filtro con la lista anterior todavía a la vista. */
  refreshing: boolean;
  /** Intercambio con una acción en curso. */
  busyId: string | null;
  /** Clave de error de la última acción, ya lista para traducir. */
  errorKey: string | null;
}

const initialState: TradingState = {
  trades: null,
  cursor: null,
  status: null,
  loadingMore: false,
  refreshing: false,
  busyId: null,
  errorKey: null,
};

/** Un error de campo da su motivo concreto; si no, el código del problema. */
export function errorKeyOf(error: unknown): string {
  if (!(error instanceof ApiError)) return 'errors.unexpected_error';
  const reason = error.problem?.errors?.[0]?.code ?? error.code;
  return `trading.errors.${reason}`;
}

/** Intercambios de la sesión: la lista y las transiciones. */
export const TradingStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withMethods((store) => {
    const api = inject(TradingApi);

    let request = 0;

    async function refresh(status: TradeStatus | null = store.status()): Promise<void> {
      const current = ++request;
      patchState(store, { status, refreshing: true, loadingMore: false, errorKey: null });
      try {
        const page = await firstValueFrom(api.list(status ?? undefined));
        if (current !== request) return;
        patchState(store, { trades: page.items, cursor: page.nextCursor, refreshing: false });
      } catch (error) {
        if (current !== request) return;
        patchState(store, {
          trades: [],
          cursor: null,
          refreshing: false,
          errorKey: errorKeyOf(error),
        });
      }
    }

    return {
      /** Primera carga de la pantalla: empieza de cero. */
      async load(status: TradeStatus | null = store.status()): Promise<void> {
        patchState(store, { trades: null, cursor: null });
        await refresh(status);
      },

      /** Cambia el filtro sin quitar la lista anterior hasta que llega la nueva. */
      refresh,

      async loadMore(): Promise<void> {
        const cursor = store.cursor();
        if (!cursor || store.loadingMore() || store.refreshing()) return;
        const current = request;
        patchState(store, { loadingMore: true });
        try {
          const page = await firstValueFrom(api.list(store.status() ?? undefined, cursor));
          if (current !== request) return;
          patchState(store, {
            trades: [...(store.trades() ?? []), ...page.items],
            cursor: page.nextCursor,
          });
        } catch (error) {
          if (current !== request) return;
          patchState(store, { errorKey: errorKeyOf(error) });
        } finally {
          if (current === request) patchState(store, { loadingMore: false });
        }
      },

      /** Valora a la otra parte de un intercambio completado. Devuelve si salió bien. */
      async review(trade: Trade, rating: number, comment: string): Promise<boolean> {
        patchState(store, { busyId: trade.id, errorKey: null });
        try {
          const updated = await firstValueFrom(api.review(trade, rating, comment.trim()));
          patchState(store, {
            trades: (store.trades() ?? []).map((t) => (t.id === updated.id ? updated : t)),
          });
          return true;
        } catch (error) {
          patchState(store, { errorKey: errorKeyOf(error) });
          return false;
        } finally {
          patchState(store, { busyId: null });
        }
      },

      /** Aplica una transición; si otra persona se adelantó, recarga la lista. Devuelve si salió bien. */
      async act(trade: Trade, action: TradeAction, targetCollectionId?: string): Promise<boolean> {
        patchState(store, { busyId: trade.id, errorKey: null });
        try {
          const updated = await firstValueFrom(api.act(trade, action, targetCollectionId));
          patchState(store, {
            trades: (store.trades() ?? []).map((t) => (t.id === updated.id ? updated : t)),
          });
          return true;
        } catch (error) {
          const errorKey = errorKeyOf(error);
          // Si otra persona se adelantó, se recarga para enseñar el estado real y se conserva el aviso.
          if (error instanceof ApiError && error.status === 409) await refresh();
          patchState(store, { errorKey });
          return false;
        } finally {
          patchState(store, { busyId: null });
        }
      },
    };
  }),
);
