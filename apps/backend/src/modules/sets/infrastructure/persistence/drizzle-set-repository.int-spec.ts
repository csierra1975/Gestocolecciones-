import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import {
  CONTRACT_ADA,
  CONTRACT_BOB,
  CONTRACT_COLLECTION,
  setRepositoryContract,
} from '../../testing/set-repository.contract.js';
import { DrizzleSetRepository } from './drizzle-set-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

setRepositoryContract('PostgreSQL', async () => {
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
  return new DrizzleSetRepository(database.db);
});
