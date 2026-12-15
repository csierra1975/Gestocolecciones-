import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import {
  ACTIVITY_ADA,
  ACTIVITY_BOB,
  ACTIVITY_COLLECTIONS,
  activityRepositoryContract,
} from '../../testing/activity-repository.contract.js';
import { DrizzleActivityRepository } from './drizzle-activity-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

activityRepositoryContract('PostgreSQL', async () => {
  await database.truncate();
  const owners = [ACTIVITY_ADA, ACTIVITY_BOB];
  for (const [i, id] of owners.entries()) {
    await database.pool.query(
      `insert into users (id, email, password_hash, created_at, updated_at)
       values ($1, $2, 'hash', now(), now())`,
      [id, `user${String(i)}@example.com`],
    );
    await database.pool.query(
      `insert into collections (id, owner_id, type_id, type_version, name, currency, custom_fields,
         version, created_at, updated_at)
       values ($1, $2, 'videogames', 1, 'Retro', 'EUR', '[]', 1, now(), now())`,
      [ACTIVITY_COLLECTIONS[i], id],
    );
  }
  return new DrizzleActivityRepository(database.db);
});
