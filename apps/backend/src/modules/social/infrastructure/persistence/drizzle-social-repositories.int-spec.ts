import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import {
  SOCIAL_ADA,
  SOCIAL_BOB,
  socialRepositoriesContract,
} from '../../testing/social-repositories.contract.js';
import { DrizzleCommentRepository } from './drizzle-comment-repository.js';
import { DrizzleRatingRepository } from './drizzle-rating-repository.js';
import { DrizzleLikeRepository } from './drizzle-like-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

socialRepositoriesContract('PostgreSQL', async () => {
  await database.truncate();
  for (const [i, id] of [SOCIAL_ADA, SOCIAL_BOB].entries()) {
    await database.pool.query(
      `insert into users (id, email, password_hash, created_at, updated_at)
       values ($1, $2, 'hash', now(), now())`,
      [id, `user${String(i)}@example.com`],
    );
  }
  return {
    comments: new DrizzleCommentRepository(database.db),
    likes: new DrizzleLikeRepository(database.db),
    ratings: new DrizzleRatingRepository(database.db),
  };
});
