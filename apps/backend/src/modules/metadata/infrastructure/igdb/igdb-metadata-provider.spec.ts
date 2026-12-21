import { FixedClock } from '../../../../shared-kernel/testing/fixed-clock.js';
import type { PlatformMapping } from '../../application/ports/platform-mapping.js';
import { GameQuery } from '../../domain/game-query.js';
import { recordedIgdb, type RecordedIgdbOptions } from '../../testing/igdb-recordings.js';
import { metadataProviderContract } from '../../testing/metadata-provider.contract.js';
import { allowlistedFetch } from '../http/allowlisted-fetch.js';
import { escapeApicalypse, IGDB_HOSTS, IgdbMetadataProvider } from './igdb-metadata-provider.js';
import { TwitchAppToken } from './twitch-app-token.js';

const PS2 = '01940000-0000-7000-8000-000000000202';
const PS4 = '01940000-0000-7000-8000-000000000204';

/** Mapeo con los ids de IGDB del seed (PS2 = 8, PS4 = 48). */
const platforms: PlatformMapping = {
  toExternal: (_provider, platformId) =>
    Promise.resolve({ [PS2]: '8', [PS4]: '48' }[platformId] ?? null),
  toInternal: (_provider, ids) =>
    Promise.resolve(ids.flatMap((id) => (id === '8' ? [PS2] : id === '48' ? [PS4] : []))),
};

function make(options: RecordedIgdbOptions = {}) {
  const recorded = recordedIgdb(options);
  const http = allowlistedFetch(IGDB_HOSTS, recorded.fetch);
  const token = new TwitchAppToken('client', 'secret', http, new FixedClock(), 1_000);
  const provider = new IgdbMetadataProvider(http, token, platforms, {
    clientId: 'client',
    timeoutMs: 1_000,
  });
  return { provider, recorded };
}

function query(text: string, platformId?: string, tags?: string[]) {
  const result = GameQuery.create({ text, platformId, tags });
  if (!result.ok) throw new Error('consulta no válida');
  return result.value;
}

metadataProviderContract(
  'igdb (respuestas grabadas)',
  {
    working: () => Promise.resolve(make().provider),
    failing: () => Promise.resolve(make({ igdbStatus: 503 }).provider),
  },
  {
    knownQuery: { text: 'colossus' },
    knownExternalId: '1972',
    knownTitle: 'Shadow of the Colossus',
    unknownQuery: { text: 'juego que no existe' },
    unknownExternalId: '424242',
  },
);

describe('IgdbMetadataProvider', () => {
  it('traduce la respuesta: año, plataformas internas, portada y enlace de atribución', async () => {
    const result = await make().provider.search(query('colossus'));

    expect(result.ok && result.value[0]).toEqual({
      provider: 'igdb',
      externalId: '1972',
      title: 'Shadow of the Colossus',
      releaseYear: 2005,
      platformIds: [PS2],
      coverUrl: 'https://images.igdb.com/igdb/image/upload/t_cover_big/co1xyq.jpg',
      sourceUrl: 'https://www.igdb.com/games/shadow-of-the-colossus',
      tags: [
        'Adventure',
        'Puzzle',
        'Action',
        'Fantasy',
        'Open world',
        'Single player',
        'Third person',
        'boss fight',
        'horse',
      ],
    });
  });

  it('pide solo juegos principales, con sus etiquetas, y filtra por la plataforma de IGDB', async () => {
    const { provider, recorded } = make();

    await provider.search(query('colossus', PS2));

    expect(recorded.queries).toEqual([
      'search "colossus"; fields name,slug,url,first_release_date,platforms,cover.image_id,genres.name,themes.name,game_modes.name,player_perspectives.name,keywords.name; where version_parent = null & platforms = (8); limit 10;',
    ]);
  });

  it('con etiquetas pide más candidatos para poder filtrar después', async () => {
    const { provider, recorded } = make();

    await provider.search(query('colossus', undefined, ['remake']));

    expect(recorded.queries[0]).toContain('limit 40;');
  });

  it('se queda con las primeras palabras clave y descarta etiquetas repetidas o vacías', async () => {
    const keywords = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, name: `kw ${String(i)}` }));
    const { provider } = make({
      igdbStatus: 200,
      igdbBody: [
        {
          id: 1,
          name: 'Juego',
          genres: [{ name: 'Shooter' }, { name: '  ' }],
          themes: [{ name: 'shooter' }],
          keywords,
        },
      ],
    });

    const result = await provider.search(query('juego'));

    const tags = result.ok ? (result.value[0]?.tags ?? []) : [];
    expect(tags[0]).toBe('Shooter');
    expect(tags).toHaveLength(1 + 15);
  });

  it('no llama a IGDB si la plataforma no tiene equivalencia', async () => {
    const { provider, recorded } = make();

    const result = await provider.search(query('colossus', 'sin-equivalencia'));

    expect(result).toEqual({ ok: true, value: [] });
    expect(recorded.queries).toEqual([]);
  });

  it('compone la ficha con géneros, desarrolladoras, editoras y fecha ISO', async () => {
    const result = await make().provider.getDetails('1972');

    expect(result.ok && result.value).toMatchObject({
      releaseDate: '2005-10-18',
      genres: ['Adventure', 'Puzzle'],
      developers: ['Team Ico'],
      publishers: ['Sony Computer Entertainment'],
      platformIds: [PS2],
    });
  });

  it('no consulta ids que no son numéricos', async () => {
    const { provider, recorded } = make();

    expect(await provider.getDetails('1; fields *')).toEqual({ ok: true, value: null });
    expect(recorded.queries).toEqual([]);
  });

  it('escapa el texto del usuario dentro de la consulta', async () => {
    const { provider, recorded } = make();

    await provider.search(query('say "hi"; where id = 1'));

    expect(recorded.queries[0]).toContain('search "say \\"hi\\"  where id = 1";');
    expect(escapeApicalypse('a\\b')).toBe('a\\\\b');
  });

  it('reutiliza el token y pide otro tras un 401', async () => {
    const unauthorized = make({ igdbStatus: 401 });
    await unauthorized.provider.search(query('colossus'));
    expect(unauthorized.recorded.tokenRequests).toBe(2);

    const ok = make();
    await ok.provider.search(query('colossus'));
    await ok.provider.getDetails('1972');
    expect(ok.recorded.tokenRequests).toBe(1);
  });

  it.each<[string, RecordedIgdbOptions]>([
    ['error de red', { networkError: true }],
    ['límite de IGDB', { igdbStatus: 429 }],
    ['respuesta con otra forma', { igdbStatus: 200, igdbBody: [{ id: 'x' }] }],
  ])('responde como no disponible ante %s', async (_name, options) => {
    const result = await make(options).provider.search(query('colossus'));
    expect(result.ok ? null : result.error.code).toBe('external_service_unavailable');
  });
});
