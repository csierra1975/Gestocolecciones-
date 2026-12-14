import { ExternalServiceUnavailableError } from '../../../shared-kernel/domain/domain-error.js';
import { FakeMetadataProvider } from '../testing/fake-metadata-provider.js';
import { SHADOW_OF_THE_COLOSSUS } from '../testing/game.fixtures.js';
import { GetGameDetails } from './get-game-details.use-case.js';
import { SearchGames } from './search-games.use-case.js';

describe('SearchGames', () => {
  it('devuelve los candidatos y el proveedor que respondió', async () => {
    const result = await new SearchGames(new FakeMetadataProvider()).execute({ text: 'colossus' });

    expect(result.ok && result.value.provider).toBe('fake');
    expect(result.ok && result.value.items.map((game) => game.title)).toEqual([
      SHADOW_OF_THE_COLOSSUS.title,
    ]);
  });

  it('valida la consulta antes de llamar al proveedor', async () => {
    const provider = new FakeMetadataProvider();
    const result = await new SearchGames(provider).execute({ text: 'a' });

    expect(result.ok ? null : result.error.code).toBe('validation_failed');
    expect(provider.calls).toEqual([]);
  });

  it('propaga que el proveedor no está disponible', async () => {
    const provider = new FakeMetadataProvider();
    provider.failing = true;
    const result = await new SearchGames(provider).execute({ text: 'colossus' });

    expect(result.ok ? null : result.error).toBeInstanceOf(ExternalServiceUnavailableError);
  });
});

describe('GetGameDetails', () => {
  const details = new GetGameDetails(new FakeMetadataProvider());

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
    const result = await new GetGameDetails(provider).execute({
      provider: 'fake',
      externalId: '1',
    });
    expect(result.ok ? null : result.error).toBeInstanceOf(ExternalServiceUnavailableError);
  });
});
