import { recorded, recording, type RecordedApi, type RecordedOptions } from './recorded-api.js';

/*
 * Las respuestas de Scryfall están grabadas (y recortadas a los campos que se usan); las de TCGdex
 * siguen su esquema público, comprobado contra el servicio el 2026-12-22.
 */

export function recordedScryfall(options: RecordedOptions = {}): RecordedApi {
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

export function recordedTcgdex(options: RecordedOptions = {}): RecordedApi {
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
