import { readFileSync } from 'node:fs';
import type { HttpFetch } from '../infrastructure/http/allowlisted-fetch.js';

/**
 * Respuestas grabadas de IGDB y Twitch con el formato documentado de la API v4 (ninguna
 * prueba llama al servicio real). Se eligen por URL y por el cuerpo de la consulta.
 */
function recording(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`./recordings/${name}`, import.meta.url), 'utf8'));
}

export interface RecordedIgdbOptions {
  /** Respuesta forzada para todas las llamadas a IGDB (simula caídas y errores). */
  readonly igdbStatus?: number;
  readonly igdbBody?: unknown;
  /** Rechaza la conexión (error de red). */
  readonly networkError?: boolean;
}

export interface RecordedIgdb {
  readonly fetch: HttpFetch;
  /** Cuerpos de las consultas a IGDB, en orden. */
  readonly queries: string[];
  tokenRequests: number;
}

export function recordedIgdb(options: RecordedIgdbOptions = {}): RecordedIgdb {
  const state: RecordedIgdb = {
    queries: [],
    tokenRequests: 0,
    fetch: (url, init) => {
      if (options.networkError) return Promise.reject(new TypeError('fetch failed'));
      if (url.startsWith('https://id.twitch.tv/oauth2/token')) {
        state.tokenRequests++;
        return Promise.resolve(Response.json(recording('twitch-token.json')));
      }
      const body = typeof init.body === 'string' ? init.body : '';
      state.queries.push(body);
      if (options.igdbStatus !== undefined) {
        return Promise.resolve(
          Response.json(options.igdbBody ?? { message: 'error' }, { status: options.igdbStatus }),
        );
      }
      if (url === 'https://api.igdb.com/v4/games' && body.startsWith('search "colossus"')) {
        return Promise.resolve(Response.json(recording('igdb-search-colossus.json')));
      }
      if (url === 'https://api.igdb.com/v4/games' && body.includes('where id = 1972;')) {
        return Promise.resolve(Response.json(recording('igdb-details-1972.json')));
      }
      return Promise.resolve(Response.json([]));
    },
  };
  return state;
}
