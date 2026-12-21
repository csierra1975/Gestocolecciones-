import { ExternalServiceUnavailableError } from '../../../shared-kernel/domain/domain-error.js';
import { FakeLocalGameCatalog } from '../testing/fake-local-game-catalog.js';
import { FakeMetadataProvider } from '../testing/fake-metadata-provider.js';
import { GameQuery } from '../domain/game-query.js';
import { ICO, SHADOW_OF_THE_COLOSSUS } from '../testing/game.fixtures.js';
import { GetGameDetails } from './get-game-details.use-case.js';
import { MetadataProviderChain } from './metadata-provider-chain.js';
import { SearchGames } from './search-games.use-case.js';

const chainOf = (...providers: FakeMetadataProvider[]) => new MetadataProviderChain(providers);

describe('SearchGames', () => {
  it('devuelve los candidatos y el proveedor que respondió', async () => {
    const result = await new SearchGames(chainOf(new FakeMetadataProvider())).execute({
      text: 'colossus',
    });

    expect(result.ok && result.value.provider).toBe('fake');
    expect(result.ok && result.value.source).toBe('provider');
    expect(result.ok && result.value.items.map((game) => game.title)).toEqual([
      SHADOW_OF_THE_COLOSSUS.title,
    ]);
  });

  it('valida la consulta antes de llamar al proveedor', async () => {
    const provider = new FakeMetadataProvider();
    const result = await new SearchGames(chainOf(provider)).execute({ text: 'a' });

    expect(result.ok ? null : result.error.code).toBe('validation_failed');
    expect(provider.calls).toEqual([]);
  });

  it('propaga que el proveedor no está disponible', async () => {
    const provider = new FakeMetadataProvider();
    provider.failing = true;
    const result = await new SearchGames(chainOf(provider)).execute({ text: 'colossus' });

    expect(result.ok ? null : result.error).toBeInstanceOf(ExternalServiceUnavailableError);
  });
});

describe('SearchGames con etiquetas', () => {
  const games = [
    { ...SHADOW_OF_THE_COLOSSUS, externalId: '1', title: 'Metal Gear Solid', tags: ['Stealth'] },
    {
      ...ICO,
      externalId: '2',
      title: 'Metal Gear Solid: Master Collection Vol. 2',
      tags: ['Stealth', 'Bundle', 'Single player'],
    },
    { ...ICO, externalId: '3', title: 'Metal Gear Survive', tags: ['Survival', 'Multiplayer'] },
  ];

  it('deja solo los juegos que tienen todas las etiquetas pedidas', async () => {
    const provider = new FakeMetadataProvider(games);

    const result = await new SearchGames(chainOf(provider)).execute({
      text: 'metal gear',
      tags: ['stealth', 'single-player'],
    });

    expect(result.ok && result.value.items.map((game) => game.externalId)).toEqual(['2']);
    // Pide un margen al proveedor y filtra después.
    expect(provider.calls).toEqual(['search:metal gear|*|40']);
  });

  it('corta en el límite pedido después de filtrar', async () => {
    const result = await new SearchGames(chainOf(new FakeMetadataProvider(games))).execute({
      text: 'metal gear',
      tags: ['stealth'],
      limit: 1,
    });

    expect(result.ok && result.value.items.map((game) => game.externalId)).toEqual(['1']);
  });

  it('filtra también el catálogo; si ahí no queda ninguno, pregunta al proveedor', async () => {
    const provider = new FakeMetadataProvider(games);
    const local = new FakeLocalGameCatalog([{ ...games[0]!, provider: 'igdb' }]);

    const result = await new SearchGames(chainOf(provider), local).execute({
      text: 'Metal Gear Solid',
      tags: ['bundle'],
    });

    expect(result.ok && result.value.source).toBe('provider');
    expect(result.ok && result.value.items.map((game) => game.externalId)).toEqual(['2']);
  });

  describe('con una ficha antigua del catálogo, de la que solo se conocen los géneros', () => {
    // El primero encaja; del segundo el catálogo no sabe que también es «Stealth».
    const catalog = () => {
      const local = new FakeLocalGameCatalog([
        { ...games[0]!, provider: 'igdb' },
        { ...games[1]!, title: 'Metal Gear Solid', tags: ['Adventure'], provider: 'igdb' },
      ]);
      local.untagged.add('2');
      return local;
    };
    const search = (provider: FakeMetadataProvider, tags: string[]) =>
      new SearchGames(chainOf(provider), catalog()).execute({ text: 'Metal Gear Solid', tags });

    it('pregunta al proveedor en vez de descartarla', async () => {
      const result = await search(new FakeMetadataProvider(games), ['stealth']);

      expect(result.ok && result.value.source).toBe('provider');
      expect(result.ok && result.value.items.map((game) => game.externalId)).toEqual(['1', '2']);
    });

    it('si el proveedor falla o no encuentra nada, da los del catálogo que encajan', async () => {
      const failing = new FakeMetadataProvider(games);
      failing.failing = true;

      for (const provider of [failing, new FakeMetadataProvider([])]) {
        const result = await search(provider, ['stealth']);
        expect(result.ok && result.value.source).toBe('catalog');
        expect(result.ok && result.value.items.map((game) => game.externalId)).toEqual(['1']);
      }
    });

    it('sin etiquetas pedidas no gasta cuota del proveedor', async () => {
      const provider = new FakeMetadataProvider(games);

      const result = await search(provider, []);

      expect(result.ok && result.value.source).toBe('catalog');
      expect(provider.calls).toEqual([]);
    });
  });

  it('rechaza más de cinco etiquetas', async () => {
    const result = await new SearchGames(chainOf(new FakeMetadataProvider(games))).execute({
      text: 'metal gear',
      tags: ['a', 'b', 'c', 'd', 'e', 'f'],
    });

    expect(result.ok ? null : result.error.code).toBe('validation_failed');
  });
});

describe('SearchGames con catálogo local', () => {
  const known = { ...SHADOW_OF_THE_COLOSSUS, provider: 'igdb' };

  it('si el juego ya está catalogado lo devuelve sin llamar al proveedor', async () => {
    const provider = new FakeMetadataProvider();
    const local = new FakeLocalGameCatalog([known]);

    const result = await new SearchGames(chainOf(provider), local).execute({
      text: '  Shadow   of the Colossus ',
    });

    expect(result.ok && result.value).toMatchObject({
      provider: 'igdb',
      source: 'catalog',
      items: [{ externalId: known.externalId }],
    });
    expect(local.calls).toEqual(['search:Shadow of the Colossus']);
    expect(provider.calls).toEqual([]);
  });

  it('cita un solo proveedor: el del juego más parecido', async () => {
    const local = new FakeLocalGameCatalog([
      known,
      { ...SHADOW_OF_THE_COLOSSUS, provider: 'rawg', externalId: '4562' },
    ]);

    const result = await new SearchGames(chainOf(new FakeMetadataProvider()), local).execute({
      text: 'Shadow of the Colossus',
    });

    expect(result.ok && result.value.items.map((game) => game.provider)).toEqual(['igdb']);
  });

  it('si no está catalogado pregunta al proveedor', async () => {
    const provider = new FakeMetadataProvider();
    const local = new FakeLocalGameCatalog();

    const result = await new SearchGames(chainOf(provider), local).execute({ text: 'colossus' });

    expect(result.ok && result.value.source).toBe('provider');
    expect(result.ok && result.value.provider).toBe('fake');
    expect(local.calls).toEqual(['search:colossus']);
    expect(provider.calls).toHaveLength(1);
  });

  it('acota el catálogo por plataforma', async () => {
    const provider = new FakeMetadataProvider();
    const local = new FakeLocalGameCatalog([known]);

    const result = await new SearchGames(chainOf(provider), local).execute({
      text: 'Shadow of the Colossus',
      platformId: '00000000-0000-7000-8000-0000000000ff',
    });

    expect(result.ok && result.value.source).toBe('provider');
  });

  it('con skipCatalog va directamente al proveedor', async () => {
    const provider = new FakeMetadataProvider();
    const local = new FakeLocalGameCatalog([known]);

    const result = await new SearchGames(chainOf(provider), local).execute({
      text: 'Shadow of the Colossus',
      skipCatalog: true,
    });

    expect(result.ok && result.value.source).toBe('provider');
    expect(local.calls).toEqual([]);
  });

  it('no consulta el catálogo si la consulta no es válida', async () => {
    const local = new FakeLocalGameCatalog([known]);

    await new SearchGames(chainOf(new FakeMetadataProvider()), local).execute({ text: 'a' });

    expect(local.calls).toEqual([]);
  });
});

describe('GetGameDetails con catálogo local', () => {
  it('si el juego ya está catalogado lo saca de ahí sin llamar al proveedor', async () => {
    const provider = new FakeMetadataProvider();
    const local = new FakeLocalGameCatalog([{ ...SHADOW_OF_THE_COLOSSUS, summary: 'Local' }]);
    const details = new GetGameDetails(chainOf(provider), local);

    const result = await details.execute({
      provider: 'fake',
      externalId: SHADOW_OF_THE_COLOSSUS.externalId,
    });

    expect(result.ok && result.value.summary).toBe('Local');
    expect(provider.calls).toEqual([]);
  });

  it('si no está catalogado lo pide al proveedor', async () => {
    const provider = new FakeMetadataProvider();
    const details = new GetGameDetails(chainOf(provider), new FakeLocalGameCatalog());

    const result = await details.execute({
      provider: 'fake',
      externalId: SHADOW_OF_THE_COLOSSUS.externalId,
    });

    expect(result.ok && result.value.developers).toEqual(['Team Ico']);
    expect(provider.calls).toEqual([`details:${SHADOW_OF_THE_COLOSSUS.externalId}`]);
  });
});

describe('GetGameDetails', () => {
  const details = new GetGameDetails(chainOf(new FakeMetadataProvider()));

  it('devuelve la ficha del proveedor', async () => {
    const result = await details.execute({
      provider: 'fake',
      externalId: SHADOW_OF_THE_COLOSSUS.externalId,
    });
    expect(result.ok && result.value.developers).toEqual(['Team Ico']);
  });

  it('da game_not_found si el juego o el proveedor no existen', async () => {
    const missing = await details.execute({ provider: 'fake', externalId: '0' });
    const otherProvider = await details.execute({
      provider: 'otro',
      externalId: SHADOW_OF_THE_COLOSSUS.externalId,
    });

    expect(missing.ok ? null : missing.error.code).toBe('game_not_found');
    expect(otherProvider.ok ? null : otherProvider.error.code).toBe('game_not_found');
  });

  it('propaga que el proveedor no está disponible', async () => {
    const provider = new FakeMetadataProvider();
    provider.failing = true;
    const result = await new GetGameDetails(chainOf(provider)).execute({
      provider: 'fake',
      externalId: '1',
    });
    expect(result.ok ? null : result.error).toBeInstanceOf(ExternalServiceUnavailableError);
  });
});

describe('MetadataProviderChain', () => {
  const query = (text: string, tags: string[] = []) => {
    const result = GameQuery.create({ text, tags });
    if (!result.ok) throw new Error('consulta no válida');
    return result.value;
  };

  it('responde el primero que puede; si falla, el siguiente', async () => {
    const igdb = new FakeMetadataProvider(undefined, 'igdb');
    const rawg = new FakeMetadataProvider(undefined, 'rawg');
    const chain = chainOf(igdb, rawg);

    const first = await chain.search(query('colossus'));
    igdb.failing = true;
    const fallback = await chain.search(query('colossus'));

    expect(first.ok && first.value.provider).toBe('igdb');
    expect(fallback.ok && fallback.value.provider).toBe('rawg');
    expect(fallback.ok && fallback.value.items[0]?.provider).toBe('rawg');
  });

  it('«sin resultados» no pasa al respaldo (ahorra su cuota)', async () => {
    const igdb = new FakeMetadataProvider(undefined, 'igdb');
    const rawg = new FakeMetadataProvider(undefined, 'rawg');

    const result = await chainOf(igdb, rawg).search(query('no existe'));

    expect(result.ok && result.value).toEqual({ provider: 'igdb', items: [] });
    expect(rawg.calls).toEqual([]);
  });

  it('si con las etiquetas no queda ningún juego, prueba el siguiente', async () => {
    const igdb = new FakeMetadataProvider([{ ...ICO, tags: ['Puzzle'] }], 'igdb');
    const rawg = new FakeMetadataProvider([{ ...ICO, tags: ['Puzzle', 'Atmospheric'] }], 'rawg');
    const chain = chainOf(igdb, rawg);

    const inFirst = await chain.search(query('ico', ['puzzle']));
    expect(inFirst.ok && inFirst.value.provider).toBe('igdb');
    expect(rawg.calls).toEqual([]);

    const inSecond = await chain.search(query('ico', ['atmospheric']));
    expect(inSecond.ok && inSecond.value.provider).toBe('rawg');
    expect(inSecond.ok && inSecond.value.items).toHaveLength(1);
  });

  it('si ninguno tiene juegos con esas etiquetas, responde vacío aunque el respaldo falle', async () => {
    const igdb = new FakeMetadataProvider(undefined, 'igdb');
    const rawg = new FakeMetadataProvider(undefined, 'rawg');
    const chain = chainOf(igdb, rawg);
    const none = { provider: 'igdb', items: [] };

    const both = await chain.search(query('ico', ['carreras']));
    rawg.failing = true;
    const onlyFirst = await chain.search(query('ico', ['carreras']));

    expect(both.ok && both.value).toEqual(none);
    expect(onlyFirst.ok && onlyFirst.value).toEqual(none);
  });

  it('si fallan todos devuelve el último error', async () => {
    const igdb = new FakeMetadataProvider(undefined, 'igdb');
    const rawg = new FakeMetadataProvider(undefined, 'rawg');
    igdb.failing = true;
    rawg.failing = true;

    const result = await chainOf(igdb, rawg).search(query('colossus'));

    expect(!result.ok && result.error.service).toBe('rawg');
  });

  it('las fichas se piden al proveedor del candidato', async () => {
    const details = new GetGameDetails(
      chainOf(
        new FakeMetadataProvider(undefined, 'igdb'),
        new FakeMetadataProvider(undefined, 'rawg'),
      ),
    );

    const result = await details.execute({
      provider: 'rawg',
      externalId: SHADOW_OF_THE_COLOSSUS.externalId,
    });

    expect(result.ok && result.value.provider).toBe('rawg');
  });

  it('necesita al menos un proveedor', () => {
    expect(() => new MetadataProviderChain([])).toThrow();
  });
});
