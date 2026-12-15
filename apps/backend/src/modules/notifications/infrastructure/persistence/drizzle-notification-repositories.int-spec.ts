import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import {
  NOTIF_ADA,
  NOTIF_BOB,
  notificationRepositoriesContract,
} from '../../testing/notification-repositories.contract.js';
import { DrizzleNotificationRepository } from './drizzle-notification-repository.js';
import { DrizzleOutboxRepository } from './drizzle-outbox-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

notificationRepositoriesContract('PostgreSQL', async () => {
  await database.truncate();
  for (const [i, id] of [NOTIF_ADA, NOTIF_BOB].entries()) {
    await database.pool.query(
      `insert into users (id, email, password_hash, created_at, updated_at)
       values ($1, $2, 'hash', now(), now())`,
      [id, `user${String(i)}@example.com`],
    );
  }
  return {
    outbox: new DrizzleOutboxRepository(database.db),
    notifications: new DrizzleNotificationRepository(database.db),
  };
});
