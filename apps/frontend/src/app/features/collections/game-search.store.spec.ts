import { TestBed } from '@angular/core/testing';
import { API, backend, collectionsTestingProviders, problem } from './collections.testing';
import { GameSearchStore, providerName, searchErrorKey } from './game-search.store';

const SEARCH_URL = `${API}/metadata/search`;
const candidate = (externalId: string, title: string) => ({
  provider: 'igdb',
  externalId,
  title,
  releaseYear: null,
  platformIds: [],
  coverUrl: null,
  sourceUrl: `https://www.igdb.com/games/${externalId}`,
});

function setup() {
  TestBed.configureTestingModule({
    providers: [...collectionsTestingProviders(), GameSearchStore],
  });
  return { store: TestBed.inject(GameSearchStore), http: backend() };
}

describe('GameSearchStore', () => {
  it('descarta la respuesta de una búsqueda que ya no es la última', async () => {
    const { store, http } = setup();
    const first = store.search('ico', null);
    const second = store.search('shadow', null);
    const [old, current] = http.match((req) => req.url === SEARCH_URL);

    current.flush({ provider: 'igdb', items: [candidate('1001', 'Shadow of the Colossus')] });
    await second;
    old.flush({ provider: 'igdb', items: [candidate('1002', 'Ico')] });
    await first;

    expect(store.status()).toBe('ready');
    expect(store.results().map((game) => game.title)).toEqual(['Shadow of the Colossus']);
  });

  it('con menos de dos letras vuelve al estado inicial sin llamar al servidor', async () => {
    const { store, http } = setup();
    await store.search(' s ', null);
    http.expectNone((req) => req.url === SEARCH_URL);
    expect(store.status()).toBe('idle');
  });

  it('envía la plataforma y guarda el código del error si el proveedor falla', async () => {
    const { store, http } = setup();
    const search = store.search('ico', 'ps2');
    const request = http.expectOne((req) => req.url === SEARCH_URL);
    expect(request.request.params.get('platform')).toBe('ps2');
    request.flush(problem(503, 'metadata.unavailable'), {
      status: 503,
      statusText: 'Service Unavailable',
    });
    await search;
    expect(store.status()).toBe('error');
    expect(store.errorCode()).toBe('metadata.unavailable');
  });
});

describe('textos del buscador', () => {
  it('nombra al proveedor para la atribución', () => {
    expect(providerName('igdb')).toBe('IGDB');
    expect(providerName('rawg')).toBe('RAWG');
    expect(providerName(null)).toBe('');
  });

  it('elige el aviso según el error', () => {
    expect(searchErrorKey('metadata.not_configured')).toBe('items.search.notConfigured');
    expect(searchErrorKey('metadata.rate_limited')).toBe('items.search.busy');
    expect(searchErrorKey('too_many_requests')).toBe('items.search.busy');
    expect(searchErrorKey('metadata.unavailable')).toBe('items.search.unavailable');
  });
});
