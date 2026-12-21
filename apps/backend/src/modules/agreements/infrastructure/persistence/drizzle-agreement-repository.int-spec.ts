import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import {
  agreementRepositoryContract,
  CONTRACT_ADA,
  CONTRACT_BOB,
  CONTRACT_CAT,
} from '../../testing/agreement-repository.contract.js';
import { DrizzleAgreementRepository } from './drizzle-agreement-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

agreementRepositoryContract('PostgreSQL', async () => {
  await database.truncate();
  for (const [i, id] of [CONTRACT_ADA, CONTRACT_BOB, CONTRACT_CAT].entries()) {
    await database.pool.query(
      `insert into users (id, email, password_hash, created_at, updated_at)
       values ($1, $2, 'hash', now(), now())`,
      [id, `user${String(i)}@example.com`],
    );
  }
  return new DrizzleAgreementRepository(database.db);
});
