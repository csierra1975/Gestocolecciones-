import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import {
  MOD_ADA,
  MOD_BOB,
  MOD_CAT,
  moderationRepositoriesContract,
} from '../../testing/moderation-repositories.contract.js';
import {
  DrizzleAuditLog,
  DrizzleBlockRepository,
  DrizzleReportRepository,
} from './drizzle-moderation-repositories.js';

const database = connectTestDatabase();

afterAll(() => database.close());

moderationRepositoriesContract('PostgreSQL', async () => {
  await database.truncate();
  for (const [i, id] of [MOD_ADA, MOD_BOB, MOD_CAT].entries()) {
    await database.pool.query(
      `insert into users (id, email, password_hash, created_at, updated_at)
       values ($1, $2, 'hash', now(), now())`,
      [id, `user${String(i)}@example.com`],
    );
  }
  return {
    reports: new DrizzleReportRepository(database.db),
    blocks: new DrizzleBlockRepository(database.db),
    audit: new DrizzleAuditLog(database.db),
  };
});
