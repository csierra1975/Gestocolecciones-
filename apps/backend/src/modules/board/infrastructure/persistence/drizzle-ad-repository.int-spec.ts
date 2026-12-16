import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import {
  adRepositoryContract,
  CONTRACT_ADA,
  CONTRACT_BOB,
  CONTRACT_ENTRY,
} from '../../testing/ad-repository.contract.js';
import { DrizzleAdRepository } from './drizzle-ad-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

adRepositoryContract('PostgreSQL', async () => {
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
  return new DrizzleAdRepository(database.db);
});
