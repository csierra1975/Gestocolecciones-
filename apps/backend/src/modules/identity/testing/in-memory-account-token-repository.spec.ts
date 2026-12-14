import { accountTokenRepositoryContract } from './account-token-repository.contract.js';
import { InMemoryAccountTokenRepository } from './in-memory-account-token-repository.js';
import { InMemoryUserRepository } from './in-memory-user-repository.js';

accountTokenRepositoryContract('in-memory', () =>
  Promise.resolve({
    tokens: new InMemoryAccountTokenRepository(),
    users: new InMemoryUserRepository(),
  }),
);
