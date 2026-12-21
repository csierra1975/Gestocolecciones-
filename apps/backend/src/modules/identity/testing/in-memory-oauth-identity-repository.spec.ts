import { InMemoryOAuthIdentityRepository } from './in-memory-oauth-identity-repository.js';
import { InMemoryUserRepository } from './in-memory-user-repository.js';
import { oauthIdentityRepositoryContract } from './oauth-identity-repository.contract.js';

oauthIdentityRepositoryContract('in-memory', () =>
  Promise.resolve({
    identities: new InMemoryOAuthIdentityRepository(),
    users: new InMemoryUserRepository(),
  }),
);
