import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  MetadataApi,
  type GameCandidate,
  type GameDetails,
} from '../../data-access/metadata/metadata-api.service';
import { toApiError } from './feedback';

export const GAME_SEARCH_MIN_LENGTH = 2;

type SearchStatus = 'idle' | 'loading' | 'ready' | 'error';

interface GameSearchState {
  status: SearchStatus;
  /** Proveedor que respondió (para la atribución). */
  provider: string | null;
  results: GameCandidate[];
  errorCode: string | null;
  /** Juego cuya ficha se está trayendo al elegirlo. */
  picking: string | null;
}

const initialState: GameSearchState = {
  status: 'idle',
  provider: null,
  results: [],
  errorCode: null,
  picking: null,
};

/**
 * Buscador del alta asistida. Cada búsqueda descarta la respuesta de la anterior si llega
 * tarde; si el proveedor falla, la pantalla sigue ofreciendo el alta manual.
 */
export const GameSearchStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(MetadataApi)) => {
    let request = 0;
    return {
      async search(text: string, platformId: string | null): Promise<void> {
        const current = ++request;
        if (text.trim().length < GAME_SEARCH_MIN_LENGTH) {
          patchState(store, initialState);
          return;
        }
        patchState(store, { status: 'loading', errorCode: null });
        try {
          const result = await firstValueFrom(api.search(text.trim(), platformId));
          if (current !== request) return;
          patchState(store, { status: 'ready', provider: result.provider, results: result.items });
        } catch (error) {
          if (current !== request) return;
          patchState(store, { status: 'error', results: [], errorCode: toApiError(error).code });
        }
      },
      /** Trae la ficha completa del candidato elegido; null si no se pudo. */
      async pick(candidate: GameCandidate): Promise<GameDetails | null> {
        patchState(store, { picking: candidate.externalId, errorCode: null });
        try {
          return await firstValueFrom(api.details(candidate.provider, candidate.externalId));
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

/** Nombre visible del proveedor para la atribución («Datos de IGDB»). */
export function providerName(provider: string | null): string {
  switch (provider) {
    case 'igdb':
      return 'IGDB';
    case 'rawg':
      return 'RAWG';
    default:
      return provider ?? '';
  }
}

/** Clave del aviso cuando el buscador no puede responder. */
export function searchErrorKey(code: string | null): string {
  if (code === 'metadata.not_configured') return 'items.search.notConfigured';
  if (code === 'too_many_requests' || code === 'metadata.rate_limited') {
    return 'items.search.busy';
  }
  return 'items.search.unavailable';
}
