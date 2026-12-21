import { Logger } from '@nestjs/common';
import type { PlatformMapping } from '../../application/ports/platform-mapping.js';
import { GameQuery } from '../../domain/game-query.js';
import { metadataProviderContract } from '../../testing/metadata-provider.contract.js';
import { recordedRawg, type RecordedRawgOptions } from '../../testing/rawg-recordings.js';
import { allowlistedFetch } from '../http/allowlisted-fetch.js';
import { RAWG_HOSTS, RawgMetadataProvider } from './rawg-metadata-provider.js';

const PS2 = '01940000-0000-7000-8000-000000000202';
const PS4 = '01940000-0000-7000-8000-000000000204';

/** Mapeo con los ids de RAWG del seed (PS2 = 15, PS4 = 18). */
const platforms: PlatformMapping = {
  toExternal: (_provider, platformId) =>
    Promise.resolve({ [PS2]: '15', [PS4]: '18' }[platformId] ?? null),
  toInternal: (_provider, ids) =>
    Promise.resolve(ids.flatMap((id) => (id === '15' ? [PS2] : id === '18' ? [PS4] : []))),
};

function make(options: RecordedRawgOptions = {}) {
  const recorded = recordedRawg(options);
  const provider = new RawgMetadataProvider(
    allowlistedFetch(RAWG_HOSTS, recorded.fetch),
    platforms,
    { apiKey: 'test-key', timeoutMs: 1_000 },
  );
  return { provider, recorded };
}

function query(text: string, platformId?: string) {
  const result = GameQuery.create({ text, platformId });
  if (!result.ok) throw new Error('consulta no válida');
  return result.value;
}

beforeEach(() => {
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
});

metadataProviderContract(
  'rawg (respuestas grabadas)',
  {
    working: () => Promise.resolve(make().provider),
    failing: () => Promise.resolve(make({ status: 502 }).provider),
  },
  {
    knownQuery: { text: 'colossus' },
    knownExternalId: '4562',
    knownTitle: 'Shadow of the Colossus',
    unknownQuery: { text: 'juego que no existe' },
    unknownExternalId: '424242',
  },
);

describe('RawgMetadataProvider', () => {
  it('traduce la respuesta: año, plataformas internas, portada y enlace de atribución', async () => {
    const result = await make().provider.search(query('colossus'));

    expect(result.ok && result.value).toEqual([
      {
        provider: 'rawg',
        externalId: '4562',
        title: 'Shadow of the Colossus',
        releaseYear: 2005,
        platformIds: [PS2],
        coverUrl: 'https://media.rawg.io/media/games/sotc/background.jpg',
        sourceUrl: 'https://rawg.io/games/shadow-of-the-colossus',
        // Géneros y etiquetas en inglés, sin repetir («action» ya es un género).
        tags: ['Action', 'Singleplayer', 'Steam Achievements'],
      },
      expect.objectContaining({
        externalId: '4563',
        coverUrl: null,
        platformIds: [PS4],
        tags: [],
      }),
    ]);
  });

  it('busca con la clave, el tamaño de página y la plataforma de RAWG', async () => {
    const { provider, recorded } = make();

    await provider.search(query('colossus', PS2));

    const [url] = recorded.urls;
    expect(`${url?.origin ?? ''}${url?.pathname ?? ''}`).toBe('https://api.rawg.io/api/games');
    expect(Object.fromEntries(url?.searchParams ?? [])).toEqual({
      search: 'colossus',
      search_precise: 'true',
      page_size: '10',
      platforms: '15',
      key: 'test-key',
    });
  });

  it('no llama a RAWG si la plataforma no tiene equivalencia ni con ids no numéricos', async () => {
    const { provider, recorded } = make();

    const search = await provider.search(query('colossus', '01940000-0000-7000-8000-000000000702'));
    const details = await provider.getDetails('../platforms');

    expect(search.ok && search.value).toEqual([]);
    expect(details.ok && details.value).toBeNull();
    expect(recorded.urls).toEqual([]);
  });

  it('trae la ficha completa: sinopsis, géneros, desarrollo y distribución', async () => {
    const result = await make().provider.getDetails('4562');

    expect(result.ok && result.value).toMatchObject({
      summary: 'Un joven llega a una tierra prohibida.',
      releaseDate: '2005-10-18',
      genres: ['Action', 'Adventure'],
      developers: ['Team Ico'],
      publishers: ['Sony Computer Entertainment'],
    });
  });

  it('trata como caído un error de red, una respuesta inválida o la clave rechazada', async () => {
    for (const options of [
      { networkError: true },
      { status: 200, body: { results: 'x' } },
      { status: 401 },
    ]) {
      const result = await make(options).provider.search(query('colossus'));
      expect(!result.ok && result.error.code).toBe('external_service_unavailable');
    }
  });
});
