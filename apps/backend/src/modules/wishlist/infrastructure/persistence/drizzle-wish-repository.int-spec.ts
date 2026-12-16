import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import {
  CONTRACT_ADA,
  CONTRACT_BOB,
  CONTRACT_ENTRY,
  wishRepositoryContract,
} from '../../testing/wish-repository.contract.js';
import { DrizzleWishRepository } from './drizzle-wish-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

wishRepositoryContract('PostgreSQL', async () => {
  await database.truncate();
  for (const [i, id] of [CONTRACT_ADA, CONTRACT_BOB].entries()) {
    await database.pool.query(
      `insert into users (id, email, password_hash, created_at, updated_at)
       values ($1, $2, 'hash', now(), now())`,
      [id, `user${String(i)}@example.com`],
    );
  }
  await database.pool.query(
    `insert into catalog_entries (id, type_id, kind, title, normalized_title)
     values ($1, 'videogames', 'game', 'Chrono Trigger', 'chrono trigger')`,
    [CONTRACT_ENTRY],
  );
  return new DrizzleWishRepository(database.db);
});
