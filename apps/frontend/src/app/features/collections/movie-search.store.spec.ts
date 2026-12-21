import { TestBed } from '@angular/core/testing';
import { API, backend, collectionsTestingProviders, problem } from './collections.testing';
import { movieSearchErrorKey } from './movie-search.component';
import { MovieSearchStore } from './movie-search.store';

const SEARCH_URL = `${API}/metadata/movies/search`;
const candidate = (externalId: string, title: string, releaseYear: number | null = null) => ({
  provider: 'tmdb',
  externalId,
  title,
  originalTitle: null,
  releaseYear,
  posterUrl: null,
  sourceUrl: `https://www.themoviedb.org/movie/${externalId}`,
});

function setup() {
  TestBed.configureTestingModule({
    providers: [...collectionsTestingProviders(), MovieSearchStore],
  });
  return { store: TestBed.inject(MovieSearchStore), http: backend() };
}

describe('MovieSearchStore', () => {
  it('guarda de dónde salen las películas y envía el año', async () => {
    const { store, http } = setup();
    const search = store.search('dune', 1984);
    const request = http.expectOne((req) => req.url === SEARCH_URL);
    expect(request.request.params.get('year')).toBe('1984');
    expect(request.request.params.has('skipCatalog')).toBe(false);
    request.flush({ provider: 'tmdb', source: 'catalog', items: [candidate('841', 'Dune', 1984)] });
    await search;

    expect(store.source()).toBe('catalog');
    expect(store.results().map((movie) => movie.title)).toEqual(['Dune']);
  });

  it('«buscar en TMDB» repite la búsqueda saltándose el catálogo', async () => {
    const { store, http } = setup();
    const search = store.searchProvider('dune', null);
    const request = http.expectOne((req) => req.url === SEARCH_URL);
    expect(request.request.params.get('skipCatalog')).toBe('true');
    expect(request.request.params.has('year')).toBe(false);
    request.flush({ provider: 'tmdb', source: 'provider', items: [] });
    await search;

    expect(store.source()).toBe('provider');
  });

  it('descarta la respuesta de una búsqueda que ya no es la última', async () => {
    const { store, http } = setup();
    const first = store.search('blade', null);
    const second = store.search('amelie', null);
    const [old, current] = http.match((req) => req.url === SEARCH_URL);

    current.flush({ provider: 'tmdb', source: 'provider', items: [candidate('194', 'Amélie')] });
    await second;
    old.flush({ provider: 'tmdb', source: 'provider', items: [candidate('78', 'Blade Runner')] });
    await first;

    expect(store.results().map((movie) => movie.title)).toEqual(['Amélie']);
  });

  it('guarda el código del error si TMDB no está configurado', async () => {
    const { store, http } = setup();
    const search = store.search('dune', null);
    http
      .expectOne((req) => req.url === SEARCH_URL)
      .flush(problem(503, 'metadata.not_configured'), {
        status: 503,
        statusText: 'Service Unavailable',
      });
    await search;

    expect(store.status()).toBe('error');
    expect(movieSearchErrorKey(store.errorCode())).toBe('items.movieSearch.notConfigured');
  });
});
