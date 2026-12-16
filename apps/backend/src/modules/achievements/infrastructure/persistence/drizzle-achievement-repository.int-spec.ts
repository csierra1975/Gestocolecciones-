import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import {
  achievementRepositoryContract,
  CONTRACT_ADA,
  CONTRACT_BOB,
} from '../../testing/achievement-repository.contract.js';
import { DrizzleAchievementRepository } from './drizzle-achievement-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

achievementRepositoryContract('PostgreSQL', async () => {
  await database.truncate();
  for (const [i, id] of [CONTRACT_ADA, CONTRACT_BOB].entries()) {
    await database.pool.query(
      `insert into users (id, email, password_hash, created_at, updated_at)
       values ($1, $2, 'hash', now(), now())`,
      [id, `user${String(i)}@example.com`],
    );
  }
  return new DrizzleAchievementRepository(database.db);
});
