import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import { ADA, BOB, profileRepositoryContract } from '../../testing/profile-repository.contract.js';
import { DrizzleProfileRepository } from './drizzle-profile-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

profileRepositoryContract('PostgreSQL', async () => {
  await database.truncate();
  for (const [id, email] of [
    [ADA, 'ada@example.com'],
    [BOB, 'bob@example.com'],
  ]) {
    await database.pool.query(
      `insert into users (id, email, password_hash, created_at, updated_at)
       values ($1, $2, 'hash', now(), now())`,
      [id, email],
    );
  }
  return new DrizzleProfileRepository(database.db);
});
