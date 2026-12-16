import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import {
  CONTRACT_ADA,
  CONTRACT_BOB,
  CONTRACT_COLLECTION,
  CONTRACT_ITEMS,
  loanRepositoryContract,
} from '../../testing/loan-repository.contract.js';
import { DrizzleLoanRepository } from './drizzle-loan-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

loanRepositoryContract('PostgreSQL', async () => {
  await database.truncate();
  for (const [i, id] of [CONTRACT_ADA, CONTRACT_BOB].entries()) {
    await database.pool.query(
      `insert into users (id, email, password_hash, created_at, updated_at)
       values ($1, $2, 'hash', now(), now())`,
      [id, `user${String(i)}@example.com`],
    );
  }
  await database.pool.query(
    `insert into collections (id, owner_id, type_id, type_version, name, created_at, updated_at)
     values ($1, $2, 'videogames', 1, 'Juegos', now(), now())`,
    [CONTRACT_COLLECTION, CONTRACT_ADA],
  );
  for (const itemId of CONTRACT_ITEMS) {
    await database.pool.query(
      `insert into items (id, collection_id, owner_id, kind, title, status, quantity, source,
                          created_at, updated_at)
       values ($1, $2, $3, 'game', 'Ico', 'owned', 1, 'manual', now(), now())`,
      [itemId, CONTRACT_COLLECTION, CONTRACT_ADA],
    );
  }
  return new DrizzleLoanRepository(database.db);
});
