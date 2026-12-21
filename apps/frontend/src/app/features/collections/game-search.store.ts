import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  MetadataApi,
  type CoverIdentification,
  type GameCandidate,
  type GameDetails,
  type VoiceIdentification,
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
  /** Identificación por la foto de la portada (ADR 065). */
  cover: CoverStatus;
  coverErrorCode: string | null;
  /** Textos leídos en la portada, para probar otro si el primero no era el título. */
  coverTitles: string[];
  /** Los candidatos salieron de nuestro catálogo (juegos que ya tiene alguien), no del proveedor. */
  fromCatalog: boolean;
  /** Identificación por voz (ADR 071). */
  voice: VoiceStatus;
  voiceErrorCode: string | null;
  /** Lo que se entendió al dictar el juego: transcripción, año y datos de la copia. */
  voiceResult: VoiceIdentification | null;
}

type CoverStatus = 'idle' | 'reading' | 'done' | 'error';
type VoiceStatus = 'idle' | 'listening' | 'done' | 'error';

const initialState: GameSearchState = {
  status: 'idle',
  provider: null,
  results: [],
  errorCode: null,
  picking: null,
  cover: 'idle',
  coverErrorCode: null,
  coverTitles: [],
  fromCatalog: false,
  voice: 'idle',
  voiceErrorCode: null,
  voiceResult: null,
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
      /**
       * Busca primero en nuestro catálogo compartido; con `skipCatalog`, directamente en el
       * proveedor (cuando lo que ya tenemos no es lo que la persona buscaba).
       */
      async search(text: string, platformId: string | null, skipCatalog = false): Promise<void> {
        const current = ++request;
        if (text.trim().length < GAME_SEARCH_MIN_LENGTH) {
          patchState(store, initialState);
          return;
        }
        patchState(store, { status: 'loading', errorCode: null });
        try {
          const result = await firstValueFrom(api.search(text.trim(), platformId, skipCatalog));
          if (current !== request) return;
          patchState(store, {
            status: 'ready',
            provider: result.provider,
            results: result.items,
            fromCatalog: result.source === 'catalog',
          });
        } catch (error) {
          if (current !== request) return;
          patchState(store, {
            status: 'error',
            results: [],
            fromCatalog: false,
            errorCode: toApiError(error).code,
          });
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
      /**
       * Manda la foto de la portada a identificar y muestra los juegos que encajan como si
       * fueran una búsqueda. Devuelve lo identificado, o null si falló (con su código).
       */
      async identifyCover(photo: Blob): Promise<CoverIdentification | null> {
        const current = ++request;
        patchState(store, {
          status: 'loading',
          errorCode: null,
          cover: 'reading',
          coverErrorCode: null,
          coverTitles: [],
          fromCatalog: false,
          voice: 'idle',
          voiceResult: null,
        });
        try {
          const result = await firstValueFrom(api.identifyCover(photo));
          if (current !== request) return null;
          patchState(store, {
            status: result.titles.length > 0 ? 'ready' : 'idle',
            provider: result.provider,
            results: result.items,
            cover: 'done',
            coverTitles: result.titles,
            fromCatalog: result.source === 'catalog',
          });
          return result;
        } catch (error) {
          if (current !== request) return null;
          patchState(store, {
            status: 'idle',
            results: [],
            cover: 'error',
            coverErrorCode: toApiError(error).code,
          });
          return null;
        }
      },
      /**
       * Manda lo dictado a identificar: el servidor lo transcribe, saca título y detalles y
       * devuelve los juegos que encajan, ya ordenados por lo dicho. Devuelve lo entendido, o
       * null si falló (con su código).
       */
      async identifyVoice(audio: Blob): Promise<VoiceIdentification | null> {
        const current = ++request;
        patchState(store, {
          status: 'loading',
          errorCode: null,
          voice: 'listening',
          voiceErrorCode: null,
          voiceResult: null,
          cover: 'idle',
          coverTitles: [],
          fromCatalog: false,
        });
        try {
          const result = await firstValueFrom(api.identifyVoice(audio));
          if (current !== request) return null;
          patchState(store, {
            status: result.query ? 'ready' : 'idle',
            provider: result.provider,
            results: result.items,
            voice: 'done',
            voiceResult: result,
            fromCatalog: result.source === 'catalog',
          });
          return result;
        } catch (error) {
          if (current !== request) return null;
          patchState(store, {
            status: 'idle',
            results: [],
            voice: 'error',
            voiceErrorCode: toApiError(error).code,
          });
          return null;
        }
      },
      clear(): void {
        request++;
        patchState(store, {
          ...initialState,
          coverTitles: store.coverTitles(),
          voiceResult: store.voiceResult(),
        });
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
    case 'tmdb':
      return 'TMDB';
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

/** Clave del aviso cuando no se pudo identificar lo dictado. */
export function voiceErrorKey(code: string | null): string {
  switch (code) {
    case 'voice.daily_limit':
      return 'items.search.voice.dailyLimit';
    case 'too_many_requests':
      return 'items.search.voice.busy';
    case 'voice.not_configured':
      return 'items.search.voice.notConfigured';
    case 'voice.unavailable':
      return 'items.search.voice.unavailable';
    case 'validation_failed':
    case 'payload_too_large':
      return 'items.search.voice.invalid';
    default:
      return searchErrorKey(code);
  }
}

/** Clave del aviso cuando no se pudo identificar la foto de la portada. */
export function coverErrorKey(code: string | null): string {
  switch (code) {
    case 'cover.daily_limit':
      return 'items.search.cover.dailyLimit';
    case 'too_many_requests':
      return 'items.search.cover.busy';
    case 'cover.ocr_unavailable':
      return 'items.search.cover.unavailable';
    case 'validation_failed':
    case 'payload_too_large':
      return 'items.search.cover.invalid';
    default:
      return searchErrorKey(code);
  }
}
