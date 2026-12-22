import { TestBed } from '@angular/core/testing';
import { API, backend, collectionsTestingProviders, problem } from './collections.testing';
import { workSearchErrorKey } from './work-search.component';
import { WorkSearchStore } from './work-search.store';

const SEARCH_URL = `${API}/metadata/types/movies/search`;
const movies = (text: string, filters: Record<string, unknown> = {}) => ({
  typeId: 'movies',
  text,
  filters,
});
const candidate = (externalId: string, title: string, releaseYear: number | null = null) => ({
  provider: 'tmdb',
  externalId,
  title,
  subtitle: null,
  releaseYear,
  coverUrl: null,
  sourceUrl: `https://www.themoviedb.org/movie/${externalId}`,
  facts: {},
});

function setup() {
  TestBed.configureTestingModule({
    providers: [...collectionsTestingProviders(), WorkSearchStore],
  });
  return { store: TestBed.inject(WorkSearchStore), http: backend() };
}

describe('WorkSearchStore', () => {
  it('guarda de dónde salen las películas y envía los filtros', async () => {
    const { store, http } = setup();
    const search = store.search(movies('dune', { year: 1984 }));
    const request = http.expectOne((req) => req.url === SEARCH_URL);
    expect(request.request.params.getAll('filter')).toEqual(['year:1984']);
    expect(request.request.params.has('skipCatalog')).toBe(false);
    request.flush({ provider: 'tmdb', source: 'catalog', items: [candidate('841', 'Dune', 1984)] });
    await search;

    expect(store.source()).toBe('catalog');
    expect(store.results().map((movie) => movie.title)).toEqual(['Dune']);
  });

  it('«buscar en TMDB» repite la búsqueda saltándose el catálogo', async () => {
    const { store, http } = setup();
    const search = store.searchProvider(movies('dune'));
    const request = http.expectOne((req) => req.url === SEARCH_URL);
    expect(request.request.params.get('skipCatalog')).toBe('true');
    expect(request.request.params.has('filter')).toBe(false);
    request.flush({ provider: 'tmdb', source: 'provider', items: [] });
    await search;

    expect(store.source()).toBe('provider');
  });

  it('descarta la respuesta de una búsqueda que ya no es la última', async () => {
    const { store, http } = setup();
    const first = store.search(movies('blade'));
    const second = store.search(movies('amelie'));
    const [old, current] = http.match((req) => req.url === SEARCH_URL);

    current.flush({ provider: 'tmdb', source: 'provider', items: [candidate('194', 'Amélie')] });
    await second;
    old.flush({ provider: 'tmdb', source: 'provider', items: [candidate('78', 'Blade Runner')] });
    await first;

    expect(store.results().map((movie) => movie.title)).toEqual(['Amélie']);
  });

  it('al buscar otra vez conserva los resultados hasta que llegan los nuevos', async () => {
    const { store, http } = setup();
    const first = store.search(movies('dune'));
    http
      .expectOne((req) => req.url === SEARCH_URL)
      .flush({ provider: 'tmdb', source: 'provider', items: [candidate('841', 'Dune')] });
    await first;

    const second = store.search(movies('amelie'));
    expect(store.status()).toBe('ready');
    expect(store.refreshing()).toBe(true);
    expect(store.results().map((movie) => movie.title)).toEqual(['Dune']);
    http
      .expectOne((req) => req.url === SEARCH_URL)
      .flush({ provider: 'tmdb', source: 'provider', items: [candidate('194', 'Amélie')] });
    await second;
    expect(store.refreshing()).toBe(false);
    expect(store.results().map((movie) => movie.title)).toEqual(['Amélie']);
  });

  it('guarda el código del error si TMDB no está configurado', async () => {
    const { store, http } = setup();
    const search = store.search(movies('dune'));
    http
      .expectOne((req) => req.url === SEARCH_URL)
      .flush(problem(503, 'metadata.not_configured'), {
        status: 503,
        statusText: 'Service Unavailable',
      });
    await search;

    expect(store.status()).toBe('error');
    expect(workSearchErrorKey('movies', store.errorCode())).toBe(
      'collectionTypes.movies.search.notConfigured',
    );
  });
});
