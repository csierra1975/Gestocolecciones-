import { FakeLocalMovieCatalog } from '../testing/fake-local-movie-catalog.js';
import { FakeMovieProvider } from '../testing/fake-movie-provider.js';
import { AMELIE, BLADE_RUNNER } from '../testing/movie.fixtures.js';
import { GetMovieDetails } from './get-movie-details.use-case.js';
import { SearchMovies } from './search-movies.use-case.js';

const tmdb = () => new FakeMovieProvider(undefined, 'tmdb');

describe('SearchMovies', () => {
  it('responde desde el catálogo compartido sin llamar al proveedor si ya está', async () => {
    const provider = tmdb();
    const search = new SearchMovies(provider, new FakeLocalMovieCatalog([BLADE_RUNNER]));

    const result = await search.execute({ text: 'Blade Runner' });

    expect(result.ok && result.value).toEqual({
      provider: 'tmdb',
      source: 'catalog',
      items: [expect.objectContaining({ externalId: BLADE_RUNNER.externalId })],
    });
    expect(provider.calls).toEqual([]);
  });

  it('pregunta al proveedor si el catálogo no tiene nada parecido', async () => {
    const provider = tmdb();
    const search = new SearchMovies(provider, new FakeLocalMovieCatalog([AMELIE]));

    const result = await search.execute({ text: 'blade runner', limit: 5 });

    expect(result.ok && result.value.source).toBe('provider');
    expect(result.ok && result.value.items.map((m) => m.externalId)).toEqual(['78', '335984']);
    expect(provider.calls).toEqual(['search:movie|blade runner|*|5']);
  });

  it('va directo al proveedor si se pide saltar el catálogo', async () => {
    const provider = tmdb();
    const search = new SearchMovies(provider, new FakeLocalMovieCatalog([BLADE_RUNNER]));

    const result = await search.execute({ text: 'Blade Runner', skipCatalog: true });

    expect(result.ok && result.value.source).toBe('provider');
    expect(provider.calls).toHaveLength(1);
  });

  it('propaga la caída del proveedor y valida la consulta', async () => {
    const provider = tmdb();
    provider.failing = true;
    const search = new SearchMovies(provider, new FakeLocalMovieCatalog());

    const down = await search.execute({ text: 'blade runner' });
    const invalid = await search.execute({ text: 'x' });

    expect(down.ok ? null : down.error.kind).toBe('external_service_unavailable');
    expect(invalid.ok ? null : invalid.error.kind).toBe('validation');
  });
});

describe('GetMovieDetails', () => {
  it('sale del catálogo compartido sin llamar al proveedor', async () => {
    const provider = tmdb();
    const details = new GetMovieDetails(provider, new FakeLocalMovieCatalog([BLADE_RUNNER]));

    const result = await details.execute({ provider: 'tmdb', externalId: '78' });

    expect(result).toEqual({ ok: true, value: BLADE_RUNNER });
    expect(provider.calls).toEqual([]);
  });

  it('pide la ficha al proveedor si no está catalogada', async () => {
    const provider = tmdb();
    const details = new GetMovieDetails(provider, new FakeLocalMovieCatalog());

    const result = await details.execute({ provider: 'tmdb', externalId: AMELIE.externalId });

    expect(result.ok && result.value.title).toBe(AMELIE.title);
    expect(provider.calls).toEqual([`details:${AMELIE.externalId}`]);
  });

  it.each([
    { provider: 'tmdb', externalId: '424242' },
    { provider: 'igdb', externalId: '78' },
  ])(
    'responde movie_not_found si no existe o el proveedor no es de películas (%#)',
    async (input) => {
      const details = new GetMovieDetails(tmdb(), new FakeLocalMovieCatalog());

      const result = await details.execute(input);

      expect(result.ok ? null : result.error.code).toBe('movie_not_found');
    },
  );
});
