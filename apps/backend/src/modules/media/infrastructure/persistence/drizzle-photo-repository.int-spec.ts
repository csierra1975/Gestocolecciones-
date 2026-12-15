import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import {
  CONTRACT_OTHER_ITEM,
  photoRepositoryContract,
} from '../../testing/photo-repository.contract.js';
import { PHOTO_COLLECTION, PHOTO_ITEM, PHOTO_OWNER } from '../../testing/photo.builder.js';
import { DrizzlePhotoRepository } from './drizzle-photo-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

async function seed(): Promise<void> {
  await database.truncate();
  await database.pool.query(
    `insert into users (id, email, password_hash, created_at, updated_at)
     values ($1, 'ada@example.com', 'hash', now(), now())`,
    [PHOTO_OWNER],
  );
  await database.pool.query(
    `insert into collections (id, owner_id, type_id, type_version, name, created_at, updated_at)
     values ($1, $2, 'videogames', 1, 'Juegos', now(), now())`,
    [PHOTO_COLLECTION, PHOTO_OWNER],
  );
  for (const itemId of [PHOTO_ITEM, CONTRACT_OTHER_ITEM]) {
    await database.pool.query(
      `insert into items (id, collection_id, owner_id, kind, title, status, quantity, source,
                          created_at, updated_at)
       values ($1, $2, $3, 'game', 'Ico', 'owned', 1, 'manual', now(), now())`,
      [itemId, PHOTO_COLLECTION, PHOTO_OWNER],
    );
  }
}

photoRepositoryContract('drizzle', async () => {
  await seed();
  return {
    repo: new DrizzlePhotoRepository(database.db),
    removeItem: async (itemId) => {
      await database.pool.query('delete from items where id = $1', [itemId]);
    },
  };
});
