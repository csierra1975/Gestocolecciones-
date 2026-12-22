import { Logger } from '@nestjs/common';
import { WorkQuery, type WorkFilters } from '../../domain/work-query.js';
import { recordedTcgdex } from '../../testing/card-recordings.js';
import type { RecordedOptions } from '../../testing/recorded-api.js';
import { workProviderContract } from '../../testing/work-provider.contract.js';
import { allowlistedFetch } from '../http/allowlisted-fetch.js';
import { TCGDEX_HOSTS, TcgdexCardProvider } from './tcgdex-card-provider.js';

function make(options: RecordedOptions = {}) {
  const recorded = recordedTcgdex(options);
  const provider = new TcgdexCardProvider(allowlistedFetch(TCGDEX_HOSTS, recorded.fetch), {
    language: 'es',
    timeoutMs: 1_000,
  });
  return { provider, recorded };
}

function query(text: string, filters: WorkFilters = {}, limit = 40) {
  const result = WorkQuery.create({ typeId: 'pokemon_cards', text, filters, limit });
  if (!result.ok) throw new Error('consulta no válida');
  return result.value;
}

const idsFor = async (filters: WorkFilters) => {
  const result = await make().provider.search(query('pikachu', filters));
  return result.ok ? result.value.map((work) => work.externalId) : null;
};

beforeEach(() => {
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
});

workProviderContract(
  'tcgdex (respuestas con su esquema)',
  {
    working: () => Promise.resolve(make().provider),
    failing: () => Promise.resolve(make({ status: 502 }).provider),
  },
  {
    knownQuery: { typeId: 'pokemon_cards', text: 'pikachu' },
    knownExternalId: 'sv03.5-025',
    knownTitle: 'Pikachu',
    unknownQuery: { typeId: 'pokemon_cards', text: 'carta que no existe' },
    unknownExternalId: 'sv99-1',
  },
);

describe('TcgdexCardProvider', () => {
  it('primero las que se llaman igual y las más recientes; en inglés si no hay otra', async () => {
    const result = await make().provider.search(query('pikachu'));

    const works = result.ok ? result.value : [];
    // Sin las cartas digitales de Pocket ni ids que no caben en una ruta.
    expect(works.map((work) => work.externalId)).toEqual([
      'sv03.5-025',
      'sv03.5-173',
      'swsh1-065',
      'base1-58',
      'sv08-057',
    ]);
    expect(works[0]).toEqual({
      provider: 'tcgdex',
      externalId: 'sv03.5-025',
      title: 'Pikachu',
      releaseYear: 2023,
      coverUrl: 'https://assets.tcgdex.net/es/sv/sv03.5/025/low.webp',
      sourceUrl: 'https://www.tcgdex.net/database/sv/sv03.5/025',
      facts: {
        setName: '151',
        setCode: 'sv03.5',
        collectorNumber: '025',
        originalTitle: null,
      },
    });
    expect(works[3]?.facts['setName']).toBe('Base Set');
  });

  it('filtra por expansión (nombre en los dos idiomas o código) y por número', async () => {
    expect(await idsFor({ set: '151' })).toEqual(['sv03.5-025', 'sv03.5-173']);
    expect(await idsFor({ set: 'SV03.5', collectorNumber: '25/165' })).toEqual(['sv03.5-025']);
    expect(await idsFor({ set: 'surging' })).toEqual(['sv08-057']);
    expect(await idsFor({ set: 'fulgurantes' })).toEqual(['sv08-057']);
    expect(await idsFor({ collectorNumber: '58' })).toEqual(['base1-58']);
  });

  it('manda el texto como variable y sin operadores de filtro', async () => {
    const { provider, recorded } = make();
    await provider.search(query('eq:mew|mewtwo, ex'));
    expect(recorded.requests[0]?.body).toMatchObject({
      variables: { name: 'like:eq mew mewtwo ex', lang: 'es' },
    });
  });

  it('da la ficha con los datos de la carta en el idioma configurado', async () => {
    const result = await make().provider.getDetails('sv03.5-025');
    expect(result.ok && result.value).toMatchObject({
      title: 'Pikachu',
      releaseDate: '2023-09-22',
      summary: null,
      coverUrl: 'https://assets.tcgdex.net/es/sv/sv03.5/025/high.webp',
      facts: {
        rarity: 'Común',
        cardCategory: 'Pokémon',
        pokemonTypes: ['Rayo'],
        hp: 60,
        artist: 'Naoyo Kimura',
      },
    });
  });

  it.each(['../secreto', 'sv03.5', 'sv03.5-025?x=1'])('no pide el id %s', async (id) => {
    const { provider, recorded } = make();
    expect(await provider.getDetails(id)).toEqual({ ok: true, value: null });
    expect(recorded.requests).toEqual([]);
  });

  it('distingue el límite de peticiones de una caída, y no acepta otra cosa que su formato', async () => {
    const code = async (options: RecordedOptions) => {
      const result = await make(options).provider.search(query('pikachu'));
      return result.ok ? null : result.error.code;
    };
    expect(await code({ status: 429 })).toBe('metadata.rate_limited');
    expect(await code({ networkError: true })).not.toBe('metadata.rate_limited');
    expect(await code({ body: { errors: [{ message: 'x' }] } })).not.toBeNull();
  });
});
