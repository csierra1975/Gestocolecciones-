import { recorded, recording, type RecordedApi, type RecordedOptions } from './recorded-api.js';

/** Respuestas de Open Library grabadas el 2026-12-22 (de las búsquedas, solo los campos pedidos). */
export function recordedOpenLibrary(options: RecordedOptions = {}): RecordedApi {
  return recorded((url) => {
    if (url.pathname === '/api/books') {
      const id = url.searchParams.get('bibkeys')?.replace('OLID:', '') ?? '';
      return Response.json(
        ['OL37070014M', 'OL63641787M'].includes(id)
          ? recording(`openlibrary-details-${id}.json`)
          : {},
      );
    }
    const query = url.searchParams.get('q') ?? '';
    const known = [
      ['"la" "sombra" "del" "viento"', 'openlibrary-search-sombra.json'],
      ['isbn:9788408043645', 'openlibrary-search-isbn.json'],
      ['edition_key:OL63641787M', 'openlibrary-search-edition.json'],
    ].find(([text]) => query === text);
    return Response.json(known?.[1] ? recording(known[1]) : { numFound: 0, docs: [] });
  }, options);
}
