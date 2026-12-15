import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import { catalogEntryRepositoryContract } from '../../testing/catalog-entry-repository.contract.js';
import { DrizzleCatalogEntryRepository } from './drizzle-catalog-entry-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

catalogEntryRepositoryContract('drizzle', async () => {
  await database.truncate();
  return new DrizzleCatalogEntryRepository(database.db);
});
