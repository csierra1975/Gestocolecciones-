import { GameQuery } from '../domain/game-query.js';
import { FakeMetadataProvider } from './fake-metadata-provider.js';
import { ICO, SHADOW_OF_THE_COLOSSUS } from './game.fixtures.js';
import { metadataProviderContract } from './metadata-provider.contract.js';

metadataProviderContract(
  'fake',
  {
    working: () => Promise.resolve(new FakeMetadataProvider()),
    failing: () => {
      const provider = new FakeMetadataProvider();
      provider.failing = true;
      return Promise.resolve(provider);
    },
  },
  {
    knownQuery: { text: 'colossus' },
    knownExternalId: SHADOW_OF_THE_COLOSSUS.externalId,
    knownTitle: SHADOW_OF_THE_COLOSSUS.title,
    unknownQuery: { text: 'juego que no existe' },
    unknownExternalId: '999999',
  },
);

describe('FakeMetadataProvider', () => {
  it('encuentra el juego en su plataforma', async () => {
    const [platformId = ''] = ICO.platformIds;
    const query = GameQuery.create({ text: 'ico', platformId });
    if (!query.ok) throw new Error('consulta no válida');

    const result = await new FakeMetadataProvider().search(query.value);

    expect(result.ok && result.value.map((game) => game.externalId)).toEqual([ICO.externalId]);
  });

  it('filtra por plataforma y anota las llamadas', async () => {
    const provider = new FakeMetadataProvider();
    const query = GameQuery.create({ text: 'ico', platformId: 'otra-plataforma' });
    if (!query.ok) throw new Error('consulta no válida');

    const result = await provider.search(query.value);

    expect(result).toEqual({ ok: true, value: [] });
    expect(provider.calls).toEqual(['search:ico|otra-plataforma|10']);
  });
});
