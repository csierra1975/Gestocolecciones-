import { FakeWorkProvider } from './fake-work-provider.js';
import { workProviderContract } from './work-provider.contract.js';
import { BLADE_RUNNER } from './movie.fixtures.js';

workProviderContract(
  'fake',
  {
    working: () => Promise.resolve(new FakeWorkProvider()),
    failing: () => {
      const provider = new FakeWorkProvider();
      provider.failing = true;
      return Promise.resolve(provider);
    },
  },
  {
    knownQuery: { typeId: 'movies', text: 'blade runner' },
    knownExternalId: BLADE_RUNNER.externalId,
    knownTitle: BLADE_RUNNER.title,
    unknownQuery: { typeId: 'movies', text: 'película que no existe' },
    unknownExternalId: '999999',
  },
);
