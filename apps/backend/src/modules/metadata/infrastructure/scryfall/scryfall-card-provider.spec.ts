import { Logger } from '@nestjs/common';
import { WorkQuery, type WorkFilters } from '../../domain/work-query.js';
import { recordedScryfall } from '../../testing/card-recordings.js';
import type { RecordedOptions } from '../../testing/recorded-api.js';
import { workProviderContract } from '../../testing/work-provider.contract.js';
import { allowlistedFetch } from '../http/allowlisted-fetch.js';
import { SCRYFALL_HOSTS, ScryfallCardProvider } from './scryfall-card-provider.js';

function make(options: RecordedOptions = {}, language = 'es') {
  const recorded = recordedScryfall(options);
  const provider = new ScryfallCardProvider(allowlistedFetch(SCRYFALL_HOSTS, recorded.fetch), {
    language,
    userAgent: 'test-agent/1.0',
    timeoutMs: 1_000,
  });
  return { provider, recorded };
}

function query(text: string, filters: WorkFilters = {}, limit = 40) {
  const result = WorkQuery.create({ typeId: 'magic_cards', text, filters, limit });
  if (!result.ok) throw new Error('consulta no válida');
  return result.value;
}

beforeEach(() => {
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
});

workProviderContract(
  'scryfall (respuestas grabadas)',
  {
    working: () => Promise.resolve(make().provider),
    failing: () => Promise.resolve(make({ status: 503 }).provider),
  },
  {
    knownQuery: { typeId: 'magic_cards', text: 'banishing light' },
    knownExternalId: 'blb-1',
    knownTitle: 'Luz de destierro',
    unknownQuery: { typeId: 'magic_cards', text: 'carta que no existe' },
    unknownExternalId: 'xyz-999',
  },
);

describe('ScryfallCardProvider', () => {
  it('junta las impresiones de una carta en varios idiomas y prefiere el configurado', async () => {
    const result = await make().provider.search(query('banishing light'));

    const works = result.ok ? result.value : [];
    expect(works.map(({ externalId, title }) => [externalId, title])).toEqual([
      ['blb-1', 'Luz de destierro'],
      ['thb-4', expect.any(String)],
      ['jou-5', expect.any(String)],
    ]);
    expect(works[0]).toEqual({
      provider: 'scryfall',
      externalId: 'blb-1',
      title: 'Luz de destierro',
      releaseYear: 2024,
      coverUrl: expect.stringMatching(/^https:\/\/cards\.scryfall\.io\/normal\/front\//),
      sourceUrl: 'https://scryfall.com/card/blb/1',
      facts: {
        setName: 'Bloomburrow',
        setCode: 'BLB',
        collectorNumber: '1',
        originalTitle: 'Banishing Light',
        rarity: 'common',
        manaCost: '{2}{W}',
        typeLine: 'Encantamiento',
        colors: ['W'],
        artist: 'Zoltan Boros',
      },
    });
  });

  it('se identifica y busca cada palabra como texto, con la expansión y el número', async () => {
    const { provider, recorded } = make();

    await provider.search(query('or "set:blb', { set: 'Bloomburrow', collectorNumber: '1' }));

    const [request] = recorded.requests;
    expect(request?.headers.get('user-agent')).toBe('test-agent/1.0');
    expect(request?.url.searchParams.get('q')).toBe(
      '"or" "set:blb" set:"Bloomburrow" cn:"1" (lang:es or lang:en) game:paper',
    );
  });

  it('en inglés no pide dos idiomas', async () => {
    const { provider, recorded } = make({}, 'en');
    const result = await provider.getDetails('blb-1');
    expect(recorded.requests[0]?.url.searchParams.get('q')).toBe(
      'set:"blb" cn:"1" (lang:en) game:paper',
    );
    expect(result.ok && result.value).toMatchObject({
      title: 'Banishing Light',
      releaseDate: '2024-08-02',
      facts: { originalTitle: null },
    });
  });

  it('en las cartas de dos caras compone el nombre y usa la cara delantera', async () => {
    const result = await make().provider.getDetails('isd-51');
    expect(result.ok && result.value).toMatchObject({
      title: 'Indagador de secretos // Aberración insectoide',
      coverUrl: expect.stringContaining('/front/'),
      facts: { manaCost: '{U}', colors: ['U'] },
    });
  });

  it('si la imagen del idioma no existe usa la inglesa, y nunca la de otro dominio', async () => {
    const card = (lang: string, status: string, host: string) => ({
      lang,
      name: 'Forest',
      set: 'blb',
      set_name: 'Bloomburrow',
      collector_number: '280',
      rarity: 'common',
      image_status: status,
      image_uris: { normal: `https://${host}/${lang}.jpg` },
    });
    const cover = async (...data: unknown[]) => {
      const found = await make({ body: { data } }).provider.getDetails('blb-280');
      return found.ok ? found.value?.coverUrl : undefined;
    };

    expect(
      await cover(
        card('es', 'placeholder', 'cards.scryfall.io'),
        card('en', 'highres_scan', 'cards.scryfall.io'),
        { inesperado: true },
      ),
    ).toBe('https://cards.scryfall.io/en.jpg');
    expect(await cover(card('es', 'lowres', 'example.com'))).toBeNull();
  });

  it.each(['../secreto', 'blb', 'BLB-1', 'blb-1?x=1'])('no pide el id %s', async (id) => {
    const { provider, recorded } = make();
    expect(await provider.getDetails(id)).toEqual({ ok: true, value: null });
    expect(recorded.requests).toEqual([]);
  });

  it('distingue el límite de peticiones de una caída, y no acepta otra cosa que su formato', async () => {
    const code = async (options: RecordedOptions) => {
      const result = await make(options).provider.search(query('banishing light'));
      return result.ok ? null : result.error.code;
    };
    expect(await code({ status: 429 })).toBe('metadata.rate_limited');
    expect(await code({ networkError: true })).not.toBe('metadata.rate_limited');
    expect(await code({ body: { hola: 1 } })).not.toBeNull();
  });
});
