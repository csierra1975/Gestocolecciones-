import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import { passkeyRepositoryContract } from '../../testing/passkey-repository.contract.js';
import { DrizzlePasskeyRepository } from './drizzle-passkey-repository.js';
import { DrizzleUserRepository } from './drizzle-user-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

passkeyRepositoryContract('drizzle', async () => {
  await database.truncate();
  return {
    passkeys: new DrizzlePasskeyRepository(database.db),
    users: new DrizzleUserRepository(database.db),
  };
});
