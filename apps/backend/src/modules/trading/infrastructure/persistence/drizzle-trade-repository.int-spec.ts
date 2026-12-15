import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import {
  CONTRACT_ADA,
  CONTRACT_BOB,
  CONTRACT_CAT,
  tradeRepositoryContract,
} from '../../testing/trade-repository.contract.js';
import { DrizzleTradeRepository } from './drizzle-trade-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

tradeRepositoryContract('PostgreSQL', async () => {
  await database.truncate();
  for (const [i, id] of [CONTRACT_ADA, CONTRACT_BOB, CONTRACT_CAT].entries()) {
    await database.pool.query(
      `insert into users (id, email, password_hash, created_at, updated_at)
       values ($1, $2, 'hash', now(), now())`,
      [id, `user${String(i)}@example.com`],
    );
  }
  return new DrizzleTradeRepository(database.db);
});
