import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import { userRepositoryContract } from '../../testing/user-repository.contract.js';
import { DrizzleUserRepository } from './drizzle-user-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

userRepositoryContract('drizzle', async () => {
  await database.truncate();
  return new DrizzleUserRepository(database.db);
});
