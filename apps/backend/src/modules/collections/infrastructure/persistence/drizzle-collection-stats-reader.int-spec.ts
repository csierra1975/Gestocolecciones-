import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import { collectionStatsReaderContract } from '../../testing/collection-stats-reader.contract.js';
import {
  CONTRACT_ADA,
  CONTRACT_BOB,
  CONTRACT_COLLECTIONS,
} from '../../testing/item-repository.contract.js';
import { DrizzleCollectionStatsReader } from './drizzle-collection-stats-reader.js';
import { DrizzleItemRepository } from './drizzle-item-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

collectionStatsReaderContract('drizzle', async () => {
  await database.truncate();
  for (const [i, owner] of [CONTRACT_ADA, CONTRACT_BOB].entries()) {
    await database.pool.query(
      `insert into users (id, email, password_hash, created_at, updated_at)
       values ($1, $2, 'hash', now(), now())`,
      [owner, `user${String(i)}@example.com`],
    );
    await database.pool.query(
      `insert into collections (id, owner_id, type_id, type_version, name, created_at, updated_at)
       values ($1, $2, 'videogames', 1, 'Juegos', now(), now())`,
      [CONTRACT_COLLECTIONS[i], owner],
    );
  }
  return {
    repo: new DrizzleItemRepository(database.db),
    reader: new DrizzleCollectionStatsReader(database.db),
  };
});
