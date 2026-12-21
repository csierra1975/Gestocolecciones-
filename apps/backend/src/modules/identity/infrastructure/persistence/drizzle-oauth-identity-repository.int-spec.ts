import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import { oauthIdentityRepositoryContract } from '../../testing/oauth-identity-repository.contract.js';
import { DrizzleOAuthIdentityRepository } from './drizzle-oauth-identity-repository.js';
import { DrizzleUserRepository } from './drizzle-user-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

oauthIdentityRepositoryContract('drizzle', async () => {
  await database.truncate();
  return {
    identities: new DrizzleOAuthIdentityRepository(database.db),
    users: new DrizzleUserRepository(database.db),
  };
});
