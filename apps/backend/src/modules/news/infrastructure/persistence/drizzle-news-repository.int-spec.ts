import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import { newsRepositoryContract } from '../../testing/news-repository.contract.js';
import { DrizzleNewsRepository } from './drizzle-news-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

newsRepositoryContract('PostgreSQL', async () => {
  await database.truncate();
  return new DrizzleNewsRepository(database.db);
});
