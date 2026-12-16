import { InMemoryRecoveryCodeRepository } from './in-memory-recovery-code-repository.js';
import { InMemoryTotpFactorRepository } from './in-memory-totp-factor-repository.js';
import { InMemoryUserRepository } from './in-memory-user-repository.js';
import { recoveryCodeRepositoryContract } from './recovery-code-repository.contract.js';
import { totpFactorRepositoryContract } from './totp-factor-repository.contract.js';

totpFactorRepositoryContract('in-memory', () =>
  Promise.resolve({
    factors: new InMemoryTotpFactorRepository(),
    users: new InMemoryUserRepository(),
  }),
);

recoveryCodeRepositoryContract('in-memory', () =>
  Promise.resolve({
    codes: new InMemoryRecoveryCodeRepository(),
    users: new InMemoryUserRepository(),
  }),
);
