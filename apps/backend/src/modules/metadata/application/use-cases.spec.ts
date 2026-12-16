import { ExternalServiceUnavailableError } from '../../../shared-kernel/domain/domain-error.js';
import { FakeLocalGameCatalog } from '../testing/fake-local-game-catalog.js';
import { FakeMetadataProvider } from '../testing/fake-metadata-provider.js';
import { GameQuery } from '../domain/game-query.js';
import { SHADOW_OF_THE_COLOSSUS } from '../testing/game.fixtures.js';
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
  const query = (text: string) => {
    const result = GameQuery.create({ text });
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
