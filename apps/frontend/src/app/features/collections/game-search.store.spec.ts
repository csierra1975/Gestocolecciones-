import { TestBed } from '@angular/core/testing';
import { API, backend, collectionsTestingProviders, problem } from './collections.testing';
import { coverErrorKey, GameSearchStore, searchErrorKey, voiceErrorKey } from './game-search.store';
import { providerName } from './metadata-providers';

const SEARCH_URL = `${API}/metadata/search`;
const candidate = (externalId: string, title: string, tags: string[] = []) => ({
  provider: 'igdb',
  externalId,
  title,
  releaseYear: null,
  platformIds: [],
  coverUrl: null,
  sourceUrl: `https://www.igdb.com/games/${externalId}`,
  tags,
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

  it('marca los resultados del catálogo y puede buscar fuera de él', async () => {
    const { store, http } = setup();
    const local = store.search('shadow', null);
    const first = http.expectOne((req) => req.url === SEARCH_URL);
    expect(first.request.params.has('skipCatalog')).toBe(false);
    first.flush({ provider: 'igdb', source: 'catalog', items: [candidate('1001', 'Shadow')] });
    await local;
    expect(store.fromCatalog()).toBe(true);

    const outside = store.search('shadow', null, true);
    const second = http.expectOne((req) => req.url === SEARCH_URL);
    expect(second.request.params.get('skipCatalog')).toBe('true');
    second.flush({ provider: 'igdb', source: 'provider', items: [candidate('1002', 'Shadow 2')] });
    await outside;
    expect(store.fromCatalog()).toBe(false);
  });

  it('al buscar otra vez conserva los resultados hasta que llegan los nuevos', async () => {
    const { store, http } = setup();
    const first = store.search('ico', null);
    http
      .expectOne((req) => req.url === SEARCH_URL)
      .flush({ provider: 'igdb', items: [candidate('1002', 'Ico')] });
    await first;

    const second = store.search('shadow', null);
    expect(store.status()).toBe('ready');
    expect(store.refreshing()).toBe(true);
    expect(store.results().map((game) => game.title)).toEqual(['Ico']);
    http
      .expectOne((req) => req.url === SEARCH_URL)
      .flush({ provider: 'igdb', items: [candidate('1001', 'Shadow')] });
    await second;
    expect(store.refreshing()).toBe(false);
    expect(store.results().map((game) => game.title)).toEqual(['Shadow']);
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

describe('GameSearchStore con etiquetas', () => {
  it('propone las etiquetas más repetidas entre los resultados', async () => {
    const { store, http } = setup();
    const search = store.search('metal gear', null);
    http
      .expectOne((req) => req.url === SEARCH_URL)
      .flush({
        provider: 'igdb',
        source: 'provider',
        items: [
          candidate('1', 'Metal Gear Solid', ['Stealth', 'Action']),
          candidate('2', 'Metal Gear Survive', ['Survival', 'Action']),
        ],
      });
    await search;

    expect(store.suggestedTags()).toEqual(['Action', 'Stealth', 'Survival']);
  });

  it('envía las etiquetas elegidas, las mantiene aunque no haya resultados y repite fuera del catálogo', async () => {
    const { store, http } = setup();
    expect(store.toggleTag('Stealth')).toBe(true);
    expect(store.toggleTag('Bundle')).toBe(true);

    const search = store.search('metal gear', null, true);
    const request = http.expectOne((req) => req.url === SEARCH_URL);
    expect(request.request.params.get('tags')).toBe('Stealth,Bundle');
    request.flush({ provider: 'igdb', source: 'provider', items: [] });
    await search;

    expect(store.skipCatalog()).toBe(true);
    expect(store.suggestedTags()).toEqual(['Stealth', 'Bundle']);

    expect(store.toggleTag('stealth')).toBe(true);
    expect(store.tags()).toEqual(['Bundle']);
    store.clearTags();
    expect(store.tags()).toEqual([]);
  });

  it('no deja elegir más de cinco etiquetas', () => {
    const { store } = setup();
    for (const tag of ['a', 'b', 'c', 'd', 'e']) store.toggleTag(tag);

    expect(store.toggleTag('f')).toBe(false);
    expect(store.tags()).toHaveLength(5);
  });

  it('no propone etiquetas con comas ni demasiado largas, y las olvida al limpiar', async () => {
    const { store, http } = setup();
    const search = store.search('hack', null);
    http
      .expectOne((req) => req.url === SEARCH_URL)
      .flush({
        provider: 'igdb',
        source: 'provider',
        items: [candidate('1', 'Hack', ['Hack, slash', 'x'.repeat(41), 'Action'])],
      });
    await search;
    expect(store.suggestedTags()).toEqual(['Action']);

    store.toggleTag('Action');
    store.clear();
    expect(store.tags()).toEqual([]);
  });

  it('sin etiquetas no envía el parámetro', async () => {
    const { store, http } = setup();
    const search = store.search('ico', null);
    const request = http.expectOne((req) => req.url === SEARCH_URL);
    expect(request.request.params.has('tags')).toBe(false);
    request.flush({ provider: 'igdb', source: 'provider', items: [] });
    await search;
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

describe('GameSearchStore: foto de la portada', () => {
  const COVER_URL = `${API}/metadata/cover-identifications`;
  const photo = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });

  it('muestra los juegos identificados como resultados y guarda los textos leídos', async () => {
    const { store, http } = setup();
    const identify = store.identifyCover(photo);
    http.expectOne(COVER_URL).flush({
      titles: ['ICO', 'Edición especial'],
      query: 'ICO',
      platformId: null,
      provider: 'igdb',
      items: [candidate('1002', 'Ico')],
    });
    const result = await identify;

    expect(result?.query).toBe('ICO');
    expect(store.status()).toBe('ready');
    expect(store.cover()).toBe('done');
    expect(store.coverTitles()).toEqual(['ICO', 'Edición especial']);
    expect(store.results().map((game) => game.title)).toEqual(['Ico']);
  });

  it('una búsqueda por título posterior gana a una identificación que llega tarde', async () => {
    const { store, http } = setup();
    const identify = store.identifyCover(photo);
    const search = store.search('shadow', null);
    http
      .expectOne((req) => req.url === SEARCH_URL)
      .flush({ provider: 'igdb', items: [candidate('1001', 'Shadow')] });
    await search;
    http.expectOne(COVER_URL).flush({
      titles: ['ICO'],
      query: 'ICO',
      platformId: null,
      provider: 'igdb',
      items: [candidate('1002', 'Ico')],
    });

    expect(await identify).toBeNull();
    expect(store.results().map((game) => game.title)).toEqual(['Shadow']);
  });

  it('guarda el código del error para avisar', async () => {
    const { store, http } = setup();
    const identify = store.identifyCover(photo);
    http
      .expectOne(COVER_URL)
      .flush(problem(503, 'cover.ocr_unavailable'), { status: 503, statusText: 'Unavailable' });

    expect(await identify).toBeNull();
    expect(store.cover()).toBe('error');
    expect(coverErrorKey(store.coverErrorCode())).toBe('items.search.cover.unavailable');
  });

  it('traduce cada error de la identificación a su aviso', () => {
    expect(coverErrorKey('cover.daily_limit')).toBe('items.search.cover.dailyLimit');
    expect(coverErrorKey('too_many_requests')).toBe('items.search.cover.busy');
    expect(coverErrorKey('validation_failed')).toBe('items.search.cover.invalid');
    expect(coverErrorKey('metadata.not_configured')).toBe('items.search.notConfigured');
  });
});

describe('GameSearchStore: voz', () => {
  const VOICE_URL = `${API}/metadata/voice-identifications`;
  const audio = new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3])], { type: 'audio/webm' });
  const heard = {
    transcript: 'Tengo el Ico de PS2 precintado',
    query: 'Ico',
    platformId: null,
    releaseYear: null,
    copy: { format: 'physical', completeness: 'sealed', edition: null },
    provider: 'igdb',
    source: 'provider',
    items: [candidate('1002', 'Ico')],
  };

  it('muestra los juegos entendidos como resultados y guarda lo dicho', async () => {
    const { store, http } = setup();
    const identify = store.identifyVoice(audio);
    const request = http.expectOne(VOICE_URL);
    expect(request.request.body).toBe(audio);
    request.flush(heard);

    expect((await identify)?.query).toBe('Ico');
    expect(store.voice()).toBe('done');
    expect(store.status()).toBe('ready');
    expect(store.voiceResult()?.copy.completeness).toBe('sealed');
    expect(store.results().map((game) => game.title)).toEqual(['Ico']);
  });

  it('sin título entendido no muestra resultados', async () => {
    const { store, http } = setup();
    const identify = store.identifyVoice(audio);
    http.expectOne(VOICE_URL).flush({ ...heard, query: null, items: [], provider: null });
    await identify;

    expect(store.status()).toBe('idle');
    expect(store.voiceResult()?.transcript).toBe(heard.transcript);
  });

  it('guarda el código del error para avisar', async () => {
    const { store, http } = setup();
    const identify = store.identifyVoice(audio);
    http
      .expectOne(VOICE_URL)
      .flush(problem(503, 'voice.not_configured'), { status: 503, statusText: 'Unavailable' });

    expect(await identify).toBeNull();
    expect(store.voice()).toBe('error');
    expect(voiceErrorKey(store.voiceErrorCode())).toBe('items.search.voice.notConfigured');
  });

  it('traduce cada error de la voz a su aviso', () => {
    expect(voiceErrorKey('voice.daily_limit')).toBe('items.search.voice.dailyLimit');
    expect(voiceErrorKey('too_many_requests')).toBe('items.search.voice.busy');
    expect(voiceErrorKey('voice.unavailable')).toBe('items.search.voice.unavailable');
    expect(voiceErrorKey('validation_failed')).toBe('items.search.voice.invalid');
    expect(voiceErrorKey('metadata.unavailable')).toBe('items.search.unavailable');
  });
});
