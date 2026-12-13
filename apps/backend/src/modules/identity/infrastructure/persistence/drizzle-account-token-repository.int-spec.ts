import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import { accountTokenRepositoryContract } from '../../testing/account-token-repository.contract.js';
import { DrizzleAccountTokenRepository } from './drizzle-account-token-repository.js';
import { DrizzleUserRepository } from './drizzle-user-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

accountTokenRepositoryContract('drizzle', async () => {
  await database.truncate();
  return {
    tokens: new DrizzleAccountTokenRepository(database.db),
    users: new DrizzleUserRepository(database.db),
  };
});
