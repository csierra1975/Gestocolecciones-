import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import { adminActionRepositoryContract } from '../../testing/admin-action-repository.contract.js';
import { DrizzleAdminActionRepository } from './drizzle-admin-action-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

adminActionRepositoryContract('drizzle', async () => {
  await database.truncate();
  return new DrizzleAdminActionRepository(database.db);
});
