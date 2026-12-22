import { readFileSync } from 'node:fs';
import type { HttpFetch } from '../infrastructure/http/allowlisted-fetch.js';

/**
 * Respuestas de los proveedores de cartas: ninguna prueba llama a los servicios. Las de Scryfall
 * están grabadas (y recortadas a los campos que se usan); las de TCGdex siguen su esquema público,
 * comprobado contra el servicio el 2026-12-22.
 */
function recording(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`./recordings/${name}`, import.meta.url), 'utf8'));
}

export interface RecordedCardsOptions {
  /** Respuesta forzada para todas las llamadas (simula caídas y errores). */
  readonly status?: number;
  readonly body?: unknown;
  readonly networkError?: boolean;
}

export interface RecordedCards {
  readonly fetch: HttpFetch;
  /** Peticiones hechas, en orden. */
  readonly requests: { readonly url: URL; readonly headers: Headers; readonly body: unknown }[];
}

function recorded(
  answer: (url: URL, body: unknown) => Response,
  options: RecordedCardsOptions,
): RecordedCards {
  const requests: RecordedCards['requests'] = [];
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

export function recordedScryfall(options: RecordedCardsOptions = {}): RecordedCards {
  return recorded((url) => {
    const query = url.searchParams.get('q') ?? '';
    const known = [
      ['"banishing"', 'scryfall-search-banishing-light.json'],
      ['set:"blb" cn:"1"', 'scryfall-details-blb-1.json'],
      ['set:"isd" cn:"51"', 'scryfall-details-isd-51.json'],
    ].find(([text]) => query.startsWith(text ?? ''));
    return known?.[1]
      ? Response.json(recording(known[1]))
      : Response.json({ object: 'error', code: 'not_found', status: 404 }, { status: 404 });
  }, options);
}

export function recordedTcgdex(options: RecordedCardsOptions = {}): RecordedCards {
  return recorded((_, body) => {
    const { variables } = body as { variables: Record<string, unknown> };
    if ('name' in variables) {
      return Response.json(
        variables['name'] === 'like:pikachu'
          ? recording('tcgdex-search-pikachu.json')
          : { data: { local: [], fallback: [], sets: [] } },
      );
    }
    return Response.json(
      variables['id'] === 'eq:sv03.5-025'
        ? recording('tcgdex-details-sv03.5-025.json')
        : { data: { local: null, fallback: null, set: null } },
    );
  }, options);
}
