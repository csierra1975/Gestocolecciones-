import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import {
  CONTRACT_ENTRIES,
  marketSnapshotRepositoryContract,
} from '../../testing/market-snapshot-repository.contract.js';
import { DrizzleMarketSnapshotRepository } from './drizzle-market-snapshot-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

marketSnapshotRepositoryContract('PostgreSQL', async () => {
  await database.truncate();
  for (const id of CONTRACT_ENTRIES) {
    await database.pool.query(
      `insert into catalog_entries (id, type_id, kind, title, normalized_title)
       values ($1, 'videogames', 'game', 'Ico', 'ico')`,
      [id],
    );
  }
  return new DrizzleMarketSnapshotRepository(database.db);
});
