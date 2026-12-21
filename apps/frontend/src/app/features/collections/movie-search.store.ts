import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  MovieMetadataApi,
  type MovieCandidate,
  type MovieDetails,
} from '../../data-access/metadata/movie-metadata-api.service';
import { toApiError } from './feedback';
import { GAME_SEARCH_MIN_LENGTH } from './game-search.store';

export const MOVIE_SEARCH_MIN_LENGTH = GAME_SEARCH_MIN_LENGTH;

type SearchStatus = 'idle' | 'loading' | 'ready' | 'error';

interface MovieSearchState {
  status: SearchStatus;
  /** Proveedor que se cita (para la atribución). */
  provider: string | null;
  /** Las películas salieron de nuestro catálogo (ya las tiene alguien) o del proveedor. */
  source: 'catalog' | 'provider' | null;
  results: MovieCandidate[];
  errorCode: string | null;
  /** Película cuya ficha se está trayendo al elegirla. */
  picking: string | null;
}

const initialState: MovieSearchState = {
  status: 'idle',
  provider: null,
  source: null,
  results: [],
  errorCode: null,
  picking: null,
};

/**
 * Buscador del alta asistida de películas. Primero responde el catálogo compartido; si no es
 * la película buscada, `searchProvider` pregunta directamente a TMDB. Cada búsqueda descarta
 * la respuesta de la anterior si llega tarde.
 */
export const MovieSearchStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(MovieMetadataApi)) => {
    let request = 0;
    const run = async (text: string, year: number | null, skipCatalog: boolean) => {
      const current = ++request;
      if (text.trim().length < MOVIE_SEARCH_MIN_LENGTH) {
        patchState(store, initialState);
        return;
      }
      patchState(store, { status: 'loading', errorCode: null });
      try {
        const result = await firstValueFrom(api.search(text.trim(), year, skipCatalog));
        if (current !== request) return;
        patchState(store, {
          status: 'ready',
          provider: result.provider,
          source: result.source,
          results: result.items,
        });
      } catch (error) {
        if (current !== request) return;
        patchState(store, { status: 'error', results: [], errorCode: toApiError(error).code });
      }
    };
    return {
      search: (text: string, year: number | null): Promise<void> => run(text, year, false),
      /** «¿No está la tuya?»: repite la búsqueda en TMDB sin mirar el catálogo. */
      searchProvider: (text: string, year: number | null): Promise<void> => run(text, year, true),
      /** Trae la ficha completa de la película elegida; null si no se pudo. */
      async pick(candidate: MovieCandidate): Promise<MovieDetails | null> {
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
