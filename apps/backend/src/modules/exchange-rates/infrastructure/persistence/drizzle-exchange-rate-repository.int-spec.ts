import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import { exchangeRateRepositoryContract } from '../../testing/exchange-rate-repository.contract.js';
import { DrizzleExchangeRateRepository } from './drizzle-exchange-rate-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

exchangeRateRepositoryContract('PostgreSQL', async () => {
  await database.truncate();
  return new DrizzleExchangeRateRepository(database.db);
});
