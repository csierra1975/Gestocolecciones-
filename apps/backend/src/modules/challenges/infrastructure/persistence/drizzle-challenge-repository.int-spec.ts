import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import {
  challengeRepositoryContract,
  CONTRACT_ADA,
  CONTRACT_BOB,
  CONTRACT_CAT,
} from '../../testing/challenge-repository.contract.js';
import { DrizzleChallengeRepository } from './drizzle-challenge-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

challengeRepositoryContract('PostgreSQL', async () => {
  await database.truncate();
  for (const [i, id] of [CONTRACT_ADA, CONTRACT_BOB, CONTRACT_CAT].entries()) {
    await database.pool.query(
      `insert into users (id, email, password_hash, created_at, updated_at)
       values ($1, $2, 'hash', now(), now())`,
      [id, `user${String(i)}@example.com`],
    );
  }
  return new DrizzleChallengeRepository(database.db);
});
