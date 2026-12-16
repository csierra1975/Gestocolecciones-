import { InMemoryPasskeyRepository } from './in-memory-passkey-repository.js';
import { InMemoryUserRepository } from './in-memory-user-repository.js';
import { passkeyRepositoryContract } from './passkey-repository.contract.js';

passkeyRepositoryContract('in-memory', () =>
  Promise.resolve({
    passkeys: new InMemoryPasskeyRepository(),
    users: new InMemoryUserRepository(),
  }),
);
