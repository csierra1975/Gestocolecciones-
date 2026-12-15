import { inject, InjectionToken } from '@angular/core';
import { IMPORT_MAX_BYTES } from '@gestocolecciones/contracts';
import { patchState, signalStore, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import type { ApiError } from '../../core/http/api-error';
import {
  ImportsApi,
  type ImportJob,
  type ImportSelection,
} from '../../data-access/imports/imports-api.service';
import { toApiError } from './feedback';

/** Cada cuánto se consulta una importación mientras se identifica o importa. */
export const IMPORT_POLL_MS = new InjectionToken<number>('IMPORT_POLL_MS', {
  factory: () => 1500,
});

type Status = 'idle' | 'uploading' | 'loading' | 'ready' | 'error';

interface ImportState {
  collectionId: string;
  status: Status;
  job: ImportJob | null;
  /** Error al subir el fichero (problemas del fichero) o al cargar la importación. */
  error: ApiError | null;
  /** Error de una acción sobre la importación (elegir, confirmar, deshacer). */
  actionError: ApiError | null;
  busy: boolean;
}

const initialState: ImportState = {
  collectionId: '',
  status: 'idle',
  job: null,
  error: null,
  actionError: null,
  busy: false,
};

const RUNNING = new Set<ImportJob['status']>(['identifying', 'importing']);

/** El fichero se puede subir: CSV y no más grande de lo que acepta la API. */
export function importFileProblem(file: File): 'too_large' | 'not_csv' | null {
  if (file.size > IMPORT_MAX_BYTES) return 'too_large';
  const csvType = ['text/csv', 'application/vnd.ms-excel', 'text/plain', ''].includes(file.type);
  return file.name.toLowerCase().endsWith('.csv') || csvType ? null : 'not_csv';
}

/** Importación de un CSV: subida, consulta del progreso, revisión, confirmación y deshacer. */
export const ImportStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(ImportsApi), pollMs = inject(IMPORT_POLL_MS)) => {
    let timer: ReturnType<typeof setTimeout> | null = null;

    const stopPolling = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    };

    const show = (job: ImportJob) => {
      patchState(store, { status: 'ready', job, error: null });
      stopPolling();
      if (RUNNING.has(job.status)) timer = setTimeout(() => void refresh(), pollMs);
    };

    async function refresh(): Promise<void> {
      const job = store.job();
      if (!job) return;
      try {
        show(await firstValueFrom(api.get(store.collectionId(), job.id)));
      } catch {
        // Un fallo de red puntual no corta la espera: se vuelve a intentar.
        stopPolling();
        timer = setTimeout(() => void refresh(), pollMs * 2);
      }
    }

    const act = async (action: () => Promise<ImportJob>): Promise<boolean> => {
      patchState(store, { busy: true, actionError: null });
      try {
        show(await action());
        patchState(store, { busy: false });
        return true;
      } catch (error) {
        patchState(store, { busy: false, actionError: toApiError(error) });
        return false;
      }
    };

    return {
      init(collectionId: string): void {
        stopPolling();
        patchState(store, { ...initialState, collectionId });
      },
      /** Retoma una importación ya empezada (p. ej. al volver a la página). */
      async open(importId: string): Promise<void> {
        stopPolling();
        patchState(store, { status: 'loading', error: null });
        try {
          show(await firstValueFrom(api.get(store.collectionId(), importId)));
        } catch (error) {
          patchState(store, { status: 'error', error: toApiError(error) });
        }
      },
      async upload(file: File): Promise<ImportJob | null> {
        patchState(store, { status: 'uploading', error: null });
        try {
          const job = await firstValueFrom(api.start(store.collectionId(), file));
          show(job);
          return job;
        } catch (error) {
          patchState(store, { status: 'idle', error: toApiError(error) });
          return null;
        }
      },
      async select(line: number, selection: ImportSelection): Promise<void> {
        const job = store.job();
        if (!job) return;
        const previous = job;
        // Se marca al momento; si la API no lo acepta, se vuelve atrás.
        patchState(store, {
          actionError: null,
          job: {
            ...job,
            rows: job.rows.map((row) => (row.line === line ? { ...row, selection } : row)),
          },
        });
        try {
          const row = await firstValueFrom(
            api.select(store.collectionId(), job.id, line, selection),
          );
          const current = store.job();
          if (current) {
            patchState(store, {
              job: { ...current, rows: current.rows.map((r) => (r.line === line ? row : r)) },
            });
          }
        } catch (error) {
          patchState(store, { job: previous, actionError: toApiError(error) });
        }
      },
      confirm(unresolved: 'manual' | 'skip'): Promise<boolean> {
        const job = store.job();
        if (!job) return Promise.resolve(false);
        return act(() => firstValueFrom(api.confirm(store.collectionId(), job.id, unresolved)));
      },
      undo(): Promise<boolean> {
        const job = store.job();
        if (!job) return Promise.resolve(false);
        return act(() => firstValueFrom(api.undo(store.collectionId(), job.id)));
      },
      clearError(): void {
        patchState(store, { error: null, actionError: null });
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
