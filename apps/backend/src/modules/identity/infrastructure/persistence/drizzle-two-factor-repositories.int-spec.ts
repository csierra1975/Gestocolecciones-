import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import { recoveryCodeRepositoryContract } from '../../testing/recovery-code-repository.contract.js';
import { totpFactorRepositoryContract } from '../../testing/totp-factor-repository.contract.js';
import { DrizzleRecoveryCodeRepository } from './drizzle-recovery-code-repository.js';
import { DrizzleTotpFactorRepository } from './drizzle-totp-factor-repository.js';
import { DrizzleUserRepository } from './drizzle-user-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

totpFactorRepositoryContract('drizzle', async () => {
  await database.truncate();
  return {
    factors: new DrizzleTotpFactorRepository(database.db),
    users: new DrizzleUserRepository(database.db),
  };
});

recoveryCodeRepositoryContract('drizzle', async () => {
  await database.truncate();
  return {
    codes: new DrizzleRecoveryCodeRepository(database.db),
    users: new DrizzleUserRepository(database.db),
  };
});
