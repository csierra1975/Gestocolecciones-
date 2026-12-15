import { inject, InjectionToken } from '@angular/core';
import { patchState, signalStore, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import type { ApiError } from '../../core/http/api-error';
import {
  ExportsApi,
  type ExportFormat,
  type ExportJob,
} from '../../data-access/exports/exports-api.service';
import { toApiError } from './feedback';

/** Cada cuánto se consulta una exportación mientras se prepara. */
export const EXPORT_POLL_MS = new InjectionToken<number>('EXPORT_POLL_MS', {
  factory: () => 1000,
});

interface ExportState {
  collectionId: string;
  job: ExportJob | null;
  starting: boolean;
  downloading: boolean;
  error: ApiError | null;
}

const initialState: ExportState = {
  collectionId: '',
  job: null,
  starting: false,
  downloading: false,
  error: null,
};

/** Exportación de una colección: pedirla, esperar a que esté lista y descargarla. */
export const ExportStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(ExportsApi), pollMs = inject(EXPORT_POLL_MS)) => {
    let timer: ReturnType<typeof setTimeout> | null = null;

    const stopPolling = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    };

    const show = (job: ExportJob) => {
      patchState(store, { job });
      stopPolling();
      if (job.status === 'preparing') timer = setTimeout(() => void refresh(), pollMs);
    };

    async function refresh(): Promise<void> {
      const job = store.job();
      if (!job) return;
      try {
        show(await firstValueFrom(api.get(store.collectionId(), job.id)));
      } catch {
        // Un fallo de red puntual no corta la espera.
        stopPolling();
        timer = setTimeout(() => void refresh(), pollMs * 2);
      }
    }

    return {
      init(collectionId: string): void {
        stopPolling();
        patchState(store, { ...initialState, collectionId });
      },
      async start(format: ExportFormat): Promise<void> {
        stopPolling();
        patchState(store, { starting: true, error: null, job: null });
        try {
          show(await firstValueFrom(api.start(store.collectionId(), format)));
        } catch (error) {
          patchState(store, { error: toApiError(error) });
        } finally {
          patchState(store, { starting: false });
        }
      },
      /** Devuelve el fichero, o null si ya no se puede descargar (el error queda en el store). */
      async file(): Promise<Blob | null> {
        const job = store.job();
        if (!job) return null;
        patchState(store, { downloading: true, error: null });
        try {
          return await firstValueFrom(api.file(store.collectionId(), job.id));
        } catch (error) {
          patchState(store, { error: toApiError(error) });
          return null;
        } finally {
          patchState(store, { downloading: false });
        }
      },
      stopPolling,
    };
  }),
  withHooks({
    onDestroy(store) {
      store.stopPolling();
    },
  }),
);
