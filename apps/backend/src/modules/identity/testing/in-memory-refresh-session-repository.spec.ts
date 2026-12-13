import { InMemoryRefreshSessionRepository } from './in-memory-refresh-session-repository.js';
import { InMemoryUserRepository } from './in-memory-user-repository.js';
import { refreshSessionRepositoryContract } from './refresh-session-repository.contract.js';

refreshSessionRepositoryContract('in-memory', () =>
  Promise.resolve({
    sessions: new InMemoryRefreshSessionRepository(),
    users: new InMemoryUserRepository(),
  }),
);
