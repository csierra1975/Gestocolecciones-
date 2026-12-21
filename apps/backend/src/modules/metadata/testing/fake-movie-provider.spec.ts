import { FakeMovieProvider } from './fake-movie-provider.js';
import { movieProviderContract } from './movie-metadata-provider.contract.js';
import { BLADE_RUNNER } from './movie.fixtures.js';

movieProviderContract(
  'fake',
  {
    working: () => Promise.resolve(new FakeMovieProvider()),
    failing: () => {
      const provider = new FakeMovieProvider();
      provider.failing = true;
      return Promise.resolve(provider);
    },
  },
  {
    knownQuery: { text: 'blade runner' },
    knownExternalId: BLADE_RUNNER.externalId,
    knownTitle: BLADE_RUNNER.title,
    unknownQuery: { text: 'película que no existe' },
    unknownExternalId: '999999',
  },
);
