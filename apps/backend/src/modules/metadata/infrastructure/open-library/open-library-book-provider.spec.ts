import { Logger } from '@nestjs/common';
import { WorkQuery, type WorkFilters } from '../../domain/work-query.js';
import { recordedOpenLibrary } from '../../testing/book-recordings.js';
import type { RecordedOptions } from '../../testing/recorded-api.js';
import { workProviderContract } from '../../testing/work-provider.contract.js';
import { allowlistedFetch } from '../http/allowlisted-fetch.js';
import { OPEN_LIBRARY_HOSTS, OpenLibraryBookProvider } from './open-library-book-provider.js';

function make(options: RecordedOptions = {}) {
  const recorded = recordedOpenLibrary(options);
  const provider = new OpenLibraryBookProvider(
    allowlistedFetch(OPEN_LIBRARY_HOSTS, recorded.fetch),
    { language: 'es', userAgent: 'test-agent/1.0', timeoutMs: 1_000 },
  );
  return { provider, recorded };
}

function query(text: string, filters: WorkFilters = {}, limit = 20) {
  const result = WorkQuery.create({ typeId: 'books', text, filters, limit });
  if (!result.ok) throw new Error('consulta no válida');
  return result.value;
}

/** Ficha de una edición con los campos dados. */
async function details(fields: object) {
  const body = {
    'OLID:OL1M': {
      details: { key: '/books/OL1M', title: 'X', authors: [{ name: 'Ana' }], ...fields },
    },
  };
  const found = await make({ body }).provider.getDetails('OL1M');
  return found.ok ? found.value : null;
}

beforeEach(() => {
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
});

workProviderContract(
  'open library (respuestas grabadas)',
  {
    working: () => Promise.resolve(make().provider),
    failing: () => Promise.resolve(make({ status: 503 }).provider),
  },
  {
    knownQuery: { typeId: 'books', text: 'la sombra del viento' },
    knownExternalId: 'OL37070014M',
    knownTitle: 'La sombra del viento',
    unknownQuery: { typeId: 'books', text: 'libro que no existe' },
    unknownExternalId: 'OL999999999999M',
  },
);

describe('OpenLibraryBookProvider', () => {
  it('da la edición que mejor encaja de cada libro, no la obra', async () => {
    const { provider, recorded } = make();

    const result = await provider.search(query('la sombra del viento'));

    expect(result.ok && result.value[0]).toEqual({
      provider: 'openlibrary',
      externalId: 'OL37070014M',
      title: 'La sombra del viento',
      releaseYear: 2016,
      coverUrl: 'https://covers.openlibrary.org/b/id/15156378-L.jpg',
      sourceUrl: 'https://openlibrary.org/books/OL37070014M',
      facts: {
        authors: ['Carlos Ruiz Zafón'],
        publisher: 'Booket',
        releaseYear: 2016,
        isbn13: '9788408163435',
        language: 'es',
      },
    });
    const [request] = recorded.requests;
    expect(request?.headers.get('user-agent')).toBe('test-agent/1.0');
    expect(request?.url.searchParams.get('lang')).toBe('es');
    // Sin la clave de la obra, la respuesta llega sin ediciones.
    expect(request?.url.searchParams.get('fields')?.split(',')).toContain('key');
  });

  it('busca cada palabra como texto, con autor, editorial y año', async () => {
    const { provider, recorded } = make();

    await provider.search(
      query('viento OR "title:x', { author: 'Ruiz Zafón', publisher: 'Pla"neta', year: 2001 }),
    );

    expect(recorded.requests[0]?.url.searchParams.get('q')).toBe(
      '"viento" "OR" "title:x" author:"Ruiz Zafón" publisher:"Planeta" publish_year:2001',
    );
  });

  it('con un ISBN pide justo esa edición; dos fichas pueden compartirlo', async () => {
    const { provider, recorded } = make();

    const result = await provider.search(query('84-08-04364-1', { publisher: 'otra' }));

    expect(recorded.requests[0]?.url.searchParams.get('q')).toBe('isbn:9788408043645');
    expect(result.ok && result.value.map(({ facts }) => facts['isbn13'])).toEqual([
      '9788408043645',
      '9788408043645',
    ]);
  });

  it('completa la ficha con las páginas; los autores que falten salen de la obra', async () => {
    const { provider, recorded } = make();

    const booket = await provider.getDetails('OL37070014M');
    expect(recorded.requests).toHaveLength(1);
    const planeta = await provider.getDetails('OL63641787M');

    expect(booket.ok && booket.value).toMatchObject({
      releaseYear: 2016,
      releaseDate: null,
      facts: { pageCount: 592, language: 'es', isbn13: '9788408163435' },
    });
    expect(planeta.ok && planeta.value).toMatchObject({
      coverUrl: null,
      facts: { authors: ['Carlos Ruiz Zafón'], publisher: 'Planeta', releaseYear: 2001 },
    });
    expect(recorded.requests).toHaveLength(3);
  });

  it.each([
    ['Oct 11, 2016', 2016],
    ['marzo de 2005', 2005],
    ['1605', 1605],
    ['19--?', null],
    ['20161011', null],
    [undefined, null],
  ])('saca el año de «%s»', async (publish_date, year) => {
    expect((await details({ publish_date }))?.releaseYear).toBe(year);
  });

  it('admite los datos a medias o con otra forma', async () => {
    expect(
      await details({
        subtitle: 'Tomo 2',
        isbn_10: ['950491036X'],
        languages: [{ key: '/languages/fin' }],
        series: ['Clásicos', 'Otra'],
        covers: [-1, 7],
        description: { type: '/type/text', value: ' Una novela. ' },
        number_of_pages: 'muchas',
        publishers: 'no es una lista',
      }),
    ).toMatchObject({
      title: 'X: Tomo 2',
      summary: 'Una novela.',
      coverUrl: 'https://covers.openlibrary.org/b/id/7-L.jpg',
      facts: {
        isbn13: '9789504910367',
        language: 'other',
        series: 'Clásicos',
        pageCount: null,
        publisher: null,
      },
    });
    expect((await details({ subtitle: 'x'.repeat(200) }))?.title).toBe('X');
  });

  it.each(['../secreto', 'OL278437W', 'OL2632116A', 'ol1m', 'OL1M&x=1'])(
    'no pide el id %s',
    async (id) => {
      const { provider, recorded } = make();
      expect(await provider.getDetails(id)).toEqual({ ok: true, value: null });
      expect(recorded.requests).toEqual([]);
    },
  );

  it('distingue el límite de peticiones de una caída, y no acepta otra cosa que su formato', async () => {
    const code = async (options: RecordedOptions) => {
      const result = await make(options).provider.search(query('la sombra del viento'));
      return result.ok ? null : result.error.code;
    };
    expect(await code({ status: 429 })).toBe('metadata.rate_limited');
    expect(await code({ networkError: true })).not.toBe('metadata.rate_limited');
    expect(await code({ body: { hola: 1 } })).not.toBeNull();
  });
});
