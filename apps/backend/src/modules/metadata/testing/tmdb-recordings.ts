import { readFileSync } from 'node:fs';
import type { HttpFetch } from '../infrastructure/http/allowlisted-fetch.js';

/**
 * Respuestas grabadas de TMDB con el formato documentado (developer.themoviedb.org); ninguna
 * prueba llama al servicio real. Se eligen por ruta y parámetros de la URL.
 */
function recording(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`./recordings/${name}`, import.meta.url), 'utf8'));
}

export interface RecordedTmdbOptions {
  /** Respuesta forzada para todas las llamadas (simula caídas y errores). */
  readonly status?: number;
  readonly body?: unknown;
  readonly networkError?: boolean;
}

export interface RecordedTmdb {
  readonly fetch: HttpFetch;
  /** Peticiones hechas, en orden. */
  readonly requests: { readonly url: URL; readonly headers: Headers }[];
}

export function recordedTmdb(options: RecordedTmdbOptions = {}): RecordedTmdb {
  const state: RecordedTmdb = {
    requests: [],
    fetch: (url, init) => {
      if (options.networkError) return Promise.reject(new TypeError('fetch failed'));
      const parsed = new URL(url);
      state.requests.push({ url: parsed, headers: new Headers(init.headers) });
      if (options.status !== undefined) {
        return Promise.resolve(
          Response.json(options.body ?? { success: false }, { status: options.status }),
        );
      }
      if (parsed.pathname === '/3/search/movie') {
        const found = parsed.searchParams.get('query') === 'blade runner';
        return Promise.resolve(
          Response.json(
            found
              ? recording('tmdb-search-blade-runner.json')
              : { page: 1, results: [], total_pages: 0, total_results: 0 },
          ),
        );
      }
      if (parsed.pathname === '/3/movie/78') {
        return Promise.resolve(Response.json(recording('tmdb-details-78.json')));
      }
      return Promise.resolve(
        Response.json(
          {
            success: false,
            status_code: 34,
            status_message: 'The resource you requested could not be found.',
          },
          { status: 404 },
        ),
      );
    },
  };
  return state;
}
