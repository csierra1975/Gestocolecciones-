import { Logger } from '@nestjs/common';
import { WorkQuery, type WorkQueryInput } from '../../domain/work-query.js';
import { workProviderContract } from '../../testing/work-provider.contract.js';
import { recordedTmdb, type RecordedTmdbOptions } from '../../testing/tmdb-recordings.js';
import { allowlistedFetch } from '../http/allowlisted-fetch.js';
import { TMDB_HOSTS, TmdbMovieProvider } from './tmdb-movie-provider.js';

function make(options: RecordedTmdbOptions = {}) {
  const recorded = recordedTmdb(options);
  const provider = new TmdbMovieProvider(allowlistedFetch(TMDB_HOSTS, recorded.fetch), {
    accessToken: 'test-token',
    language: 'es-ES',
    timeoutMs: 1_000,
  });
  return { provider, recorded };
}

function query(input: WorkQueryInput) {
  const result = WorkQuery.create(input);
  if (!result.ok) throw new Error('consulta no válida');
  return result.value;
}

beforeEach(() => {
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
});

workProviderContract(
  'tmdb (respuestas grabadas)',
  {
    working: () => Promise.resolve(make().provider),
    failing: () => Promise.resolve(make({ status: 502 }).provider),
  },
  {
    knownQuery: { typeId: 'movies', text: 'blade runner' },
    knownExternalId: '78',
    knownTitle: 'Blade Runner',
    unknownQuery: { typeId: 'movies', text: 'película que no existe' },
    unknownExternalId: '424242',
  },
);

describe('TmdbMovieProvider', () => {
  it('traduce la búsqueda: año, póster de su CDN y enlace de atribución', async () => {
    const result = await make().provider.search(query({ typeId: 'movies', text: 'blade runner' }));

    expect(result.ok && result.value).toEqual([
      {
        provider: 'tmdb',
        externalId: '78',
        title: 'Blade Runner',
        releaseYear: 1982,
        coverUrl: 'https://image.tmdb.org/t/p/w342/63N9uy8nd9j7Eog2axPQ8lbr3Wj.jpg',
        sourceUrl: 'https://www.themoviedb.org/movie/78',
        facts: { originalTitle: null },
      },
      expect.objectContaining({ externalId: '335984', releaseYear: null, coverUrl: null }),
    ]);
  });

  it('busca con el token en la cabecera (nunca en la URL), el idioma y el año', async () => {
    const { provider, recorded } = make();

    await provider.search(
      query({ typeId: 'movies', text: 'blade runner', filters: { year: 1982 } }),
    );

    const [request] = recorded.requests;
    expect(`${request?.url.origin ?? ''}${request?.url.pathname ?? ''}`).toBe(
      'https://api.themoviedb.org/3/search/movie',
    );
    expect(Object.fromEntries(request?.url.searchParams ?? [])).toEqual({
      query: 'blade runner',
      include_adult: 'false',
      page: '1',
      year: '1982',
      language: 'es-ES',
    });
    expect(request?.headers.get('authorization')).toBe('Bearer test-token');
  });

  it('trae la ficha con directores y el reparto en el orden de los créditos', async () => {
    const { provider, recorded } = make();

    const result = await provider.getDetails('78');

    expect(result.ok && result.value).toMatchObject({
      summary: 'Los Ángeles, 2019. Deckard persigue a cuatro replicantes.',
      releaseDate: '1982-06-25',
      facts: {
        originalTitle: null,
        runtimeMinutes: 117,
        genres: ['Ciencia ficción', 'Drama'],
        directors: ['Ridley Scott'],
        cast: ['Harrison Ford', 'Rutger Hauer', 'Sean Young'],
      },
    });
    expect(recorded.requests[0]?.url.searchParams.get('append_to_response')).toBe('credits');
  });

  it('no llama a TMDB con ids no numéricos', async () => {
    const { provider, recorded } = make();

    const details = await provider.getDetails('../search/movie');

    expect(details.ok && details.value).toBeNull();
    expect(recorded.requests).toEqual([]);
  });

  it.each([
    ['un 429', { status: 429 }, 'metadata.rate_limited'],
    ['un 401 (token no válido)', { status: 401 }, 'external_service_unavailable'],
    [
      'una respuesta inesperada',
      { status: 200, body: { results: 'x' } },
      'external_service_unavailable',
    ],
    ['un error de red', { networkError: true }, 'external_service_unavailable'],
  ])('trata %s como servicio no disponible', async (_case, options, code) => {
    const result = await make(options).provider.search(
      query({ typeId: 'movies', text: 'blade runner' }),
    );

    expect(result.ok ? null : result.error.code).toBe(code);
  });
});
