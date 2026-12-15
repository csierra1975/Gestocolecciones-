import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import {
  MSG_ADA,
  MSG_BOB,
  MSG_CAT,
  messagingRepositoryContract,
} from '../../testing/messaging-repository.contract.js';
import { DrizzleMessagingRepository } from './drizzle-messaging-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

messagingRepositoryContract('PostgreSQL', async () => {
  await database.truncate();
  for (const [i, id] of [MSG_ADA, MSG_BOB, MSG_CAT].entries()) {
    await database.pool.query(
      `insert into users (id, email, password_hash, created_at, updated_at)
       values ($1, $2, 'hash', now(), now())`,
      [id, `user${String(i)}@example.com`],
    );
  }
  return new DrizzleMessagingRepository(database.db);
});
