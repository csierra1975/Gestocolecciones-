import { readFileSync } from 'node:fs';
import type { HttpFetch } from '../infrastructure/http/allowlisted-fetch.js';

/**
 * Respuestas grabadas de RAWG con el formato documentado (rawg.io/apidocs); ninguna prueba
 * llama al servicio real. Se eligen por ruta y parámetros de la URL.
 */
function recording(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`./recordings/${name}`, import.meta.url), 'utf8'));
}

export interface RecordedRawgOptions {
  /** Respuesta forzada para todas las llamadas (simula caídas y errores). */
  readonly status?: number;
  readonly body?: unknown;
  readonly networkError?: boolean;
}

export interface RecordedRawg {
  readonly fetch: HttpFetch;
  /** URLs pedidas, en orden. */
  readonly urls: URL[];
}

export function recordedRawg(options: RecordedRawgOptions = {}): RecordedRawg {
  const state: RecordedRawg = {
    urls: [],
    fetch: (url) => {
      if (options.networkError) return Promise.reject(new TypeError('fetch failed'));
      const parsed = new URL(url);
      state.urls.push(parsed);
      if (options.status !== undefined) {
        return Promise.resolve(
          Response.json(options.body ?? { detail: 'error' }, { status: options.status }),
        );
      }
      if (parsed.pathname === '/api/games' && parsed.searchParams.get('search') === 'colossus') {
        return Promise.resolve(Response.json(recording('rawg-search-colossus.json')));
      }
      if (parsed.pathname === '/api/games') {
        return Promise.resolve(Response.json({ count: 0, next: null, results: [] }));
      }
      if (parsed.pathname === '/api/games/4562') {
        return Promise.resolve(Response.json(recording('rawg-details-4562.json')));
      }
      return Promise.resolve(Response.json({ detail: 'Not found.' }, { status: 404 }));
    },
  };
  return state;
}
