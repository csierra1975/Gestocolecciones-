import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import {
  type Agreement,
  type AgreementAction,
  type AgreementStatus,
  AgreementsApi,
} from './agreements-api.service';

interface AgreementsState {
  /** `null` hasta la primera carga. */
  agreements: Agreement[] | null;
  cursor: string | null;
  /** Filtro por estado; `null` los enseña todos. */
  status: AgreementStatus | null;
  loadingMore: boolean;
  /** Se cambia de filtro con la lista anterior todavía a la vista. */
  refreshing: boolean;
  /** Acuerdo con una acción en curso. */
  busyId: string | null;
  /** Clave de error de la última acción, ya lista para traducir. */
  errorKey: string | null;
}

const initialState: AgreementsState = {
  agreements: null,
  cursor: null,
  status: null,
  loadingMore: false,
  refreshing: false,
  busyId: null,
  errorKey: null,
};

/** Un error de campo da su motivo concreto; si no, el código del problema. */
export function agreementErrorKeyOf(error: unknown): string {
  if (!(error instanceof ApiError)) return 'errors.unexpected_error';
  const reason = error.problem?.errors?.[0]?.code ?? error.code;
  return `agreements.errors.${reason}`;
}

/** Acuerdos de la sesión: la lista y las transiciones. */
export const AgreementsStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withMethods((store) => {
    const api = inject(AgreementsApi);
    const replace = (updated: Agreement) =>
      patchState(store, {
        agreements: (store.agreements() ?? []).map((a) => (a.id === updated.id ? updated : a)),
      });

    let request = 0;

    async function refresh(status: AgreementStatus | null = store.status()): Promise<void> {
      const current = ++request;
      patchState(store, { status, refreshing: true, loadingMore: false, errorKey: null });
      try {
        const page = await firstValueFrom(api.list(status ?? undefined));
        if (current !== request) return;
        patchState(store, { agreements: page.items, cursor: page.nextCursor, refreshing: false });
      } catch (error) {
        if (current !== request) return;
        patchState(store, {
          agreements: [],
          cursor: null,
          refreshing: false,
          errorKey: agreementErrorKeyOf(error),
        });
      }
    }

    return {
      /** Primera carga de la pantalla: empieza de cero. */
      async load(status: AgreementStatus | null = store.status()): Promise<void> {
        patchState(store, { agreements: null, cursor: null });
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
            agreements: [...(store.agreements() ?? []), ...page.items],
            cursor: page.nextCursor,
          });
        } catch (error) {
          if (current !== request) return;
          patchState(store, { errorKey: agreementErrorKeyOf(error) });
        } finally {
          if (current === request) patchState(store, { loadingMore: false });
        }
      },

      /** Aplica una transición; si otra persona se adelantó, recarga la lista. Devuelve si salió bien. */
      async act(agreement: Agreement, action: AgreementAction): Promise<boolean> {
        patchState(store, { busyId: agreement.id, errorKey: null });
        try {
          replace(await firstValueFrom(api.act(agreement, action)));
          return true;
        } catch (error) {
          const errorKey = agreementErrorKeyOf(error);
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
