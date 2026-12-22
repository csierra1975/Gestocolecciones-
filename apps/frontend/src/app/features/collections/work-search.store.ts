import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  WorkMetadataApi,
  type WorkCandidate,
  type WorkDetails,
  type WorkSearch,
} from '../../data-access/metadata/work-metadata-api.service';
import { toApiError } from './feedback';
import { GAME_SEARCH_MIN_LENGTH } from './game-search.store';

export const WORK_SEARCH_MIN_LENGTH = GAME_SEARCH_MIN_LENGTH;

type SearchStatus = 'idle' | 'loading' | 'ready' | 'error';

interface WorkSearchState {
  status: SearchStatus;
  /** Se repite la búsqueda con los resultados anteriores todavía a la vista. */
  refreshing: boolean;
  /** Proveedor que se cita (para la atribución). */
  provider: string | null;
  /** Las obras salieron de nuestro catálogo (ya las tiene alguien) o del proveedor. */
  source: 'catalog' | 'provider' | null;
  results: WorkCandidate[];
  errorCode: string | null;
  /** Obra cuya ficha se está trayendo al elegirla. */
  picking: string | null;
}

const initialState: WorkSearchState = {
  status: 'idle',
  refreshing: false,
  provider: null,
  source: null,
  results: [],
  errorCode: null,
  picking: null,
};

/**
 * Buscador del alta asistida de cualquier tipo de colección (ADR 084). Primero responde el
 * catálogo compartido; si no es la obra buscada, `searchProvider` pregunta directamente al
 * proveedor. Cada búsqueda descarta la respuesta de la anterior si llega tarde.
 */
export const WorkSearchStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(WorkMetadataApi)) => {
    let request = 0;
    const run = async (search: WorkSearch, skipCatalog: boolean) => {
      const current = ++request;
      const text = search.text.trim();
      if (text.length < WORK_SEARCH_MIN_LENGTH) {
        patchState(store, initialState);
        return;
      }
      const listed = store.status() === 'ready';
      patchState(store, {
        status: listed ? 'ready' : 'loading',
        refreshing: listed,
        errorCode: null,
      });
      try {
        const result = await firstValueFrom(api.search({ ...search, text }, skipCatalog));
        if (current !== request) return;
        patchState(store, {
          status: 'ready',
          refreshing: false,
          provider: result.provider,
          source: result.source,
          results: result.items,
        });
      } catch (error) {
        if (current !== request) return;
        patchState(store, {
          status: 'error',
          refreshing: false,
          results: [],
          errorCode: toApiError(error).code,
        });
      }
    };
    return {
      search: (search: WorkSearch): Promise<void> => run(search, false),
      /** «¿No está la tuya?»: repite la búsqueda en el proveedor sin mirar el catálogo. */
      searchProvider: (search: WorkSearch): Promise<void> => run(search, true),
      /** Trae la ficha completa de la obra elegida; null si no se pudo. */
      async pick(typeId: string, candidate: WorkCandidate): Promise<WorkDetails | null> {
        patchState(store, { picking: candidate.externalId, errorCode: null });
        try {
          return await firstValueFrom(
            api.details(typeId, candidate.provider, candidate.externalId),
          );
        } catch (error) {
          patchState(store, { errorCode: toApiError(error).code });
          return null;
        } finally {
          patchState(store, { picking: null });
        }
      },
      clear(): void {
        request++;
        patchState(store, initialState);
      },
    };
  }),
);
