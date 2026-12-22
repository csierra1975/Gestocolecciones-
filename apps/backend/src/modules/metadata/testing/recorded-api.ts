import { readFileSync } from 'node:fs';
import type { HttpFetch } from '../infrastructure/http/allowlisted-fetch.js';

/** Lee una respuesta de `recordings/`: ninguna prueba llama a los servicios. */
export function recording(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`./recordings/${name}`, import.meta.url), 'utf8'));
}

export interface RecordedOptions {
  /** Respuesta forzada para todas las llamadas (simula caídas y errores). */
  readonly status?: number;
  readonly body?: unknown;
  readonly networkError?: boolean;
}

export interface RecordedApi {
  readonly fetch: HttpFetch;
  /** Peticiones hechas, en orden. */
  readonly requests: { readonly url: URL; readonly headers: Headers; readonly body: unknown }[];
}

/** Servicio HTTP simulado que apunta las peticiones que recibe. */
export function recorded(
  answer: (url: URL, body: unknown) => Response,
  options: RecordedOptions,
): RecordedApi {
  const requests: RecordedApi['requests'] = [];
  return {
    requests,
    fetch: (url, init) => {
      if (options.networkError) return Promise.reject(new TypeError('fetch failed'));
      const body: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : null;
      const request = { url: new URL(url), headers: new Headers(init.headers), body };
      requests.push(request);
      if (options.status !== undefined || options.body !== undefined) {
        return Promise.resolve(
          Response.json(options.body ?? {}, { status: options.status ?? 200 }),
        );
      }
      return Promise.resolve(answer(request.url, body));
    },
  };
}
