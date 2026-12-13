import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import { refreshSessionRepositoryContract } from '../../testing/refresh-session-repository.contract.js';
import { DrizzleRefreshSessionRepository } from './drizzle-refresh-session-repository.js';
import { DrizzleUserRepository } from './drizzle-user-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

refreshSessionRepositoryContract('drizzle', async () => {
  await database.truncate();
  return {
    sessions: new DrizzleRefreshSessionRepository(database.db),
    users: new DrizzleUserRepository(database.db),
  };
});
