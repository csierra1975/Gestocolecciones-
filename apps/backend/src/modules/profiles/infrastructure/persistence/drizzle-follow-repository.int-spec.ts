import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import {
  FOLLOW_USERS,
  followRepositoryContract,
} from '../../testing/follow-repository.contract.js';
import { DrizzleFollowRepository } from './drizzle-follow-repository.js';
import { DrizzleProfileRepository } from './drizzle-profile-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

followRepositoryContract('PostgreSQL', async () => {
  await database.truncate();
  for (const [i, id] of FOLLOW_USERS.entries()) {
    await database.pool.query(
      `insert into users (id, email, password_hash, created_at, updated_at)
       values ($1, $2, 'hash', now(), now())`,
      [id, `user${String(i)}@example.com`],
    );
  }
  return {
    profiles: new DrizzleProfileRepository(database.db),
    follows: new DrizzleFollowRepository(database.db),
  };
});
