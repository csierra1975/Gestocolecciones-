import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import { aCollection } from '../../testing/collection.builder.js';
import { collectionRepositoryContract } from '../../testing/collection-repository.contract.js';
import { DrizzleCollectionRepository } from './drizzle-collection-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

const USERS = ['00000000-0000-7000-8000-000000000001', '00000000-0000-7000-8000-000000000002'];

collectionRepositoryContract('drizzle', async () => {
  await database.truncate();
  for (const [i, id] of USERS.entries()) {
    await database.pool.query(
      `insert into users (id, email, password_hash, created_at, updated_at)
       values ($1, $2, 'hash', now(), now())`,
      [id, `user${String(i)}@example.com`],
    );
  }
  return new DrizzleCollectionRepository(database.db);
});

describe('tabla collections', () => {
  it('exige un propietario existente y se borra con él', async () => {
    await database.truncate();
    const repo = new DrizzleCollectionRepository(database.db);
    const owner = '00000000-0000-7000-8000-000000000009';
    const collection = aCollection().ownedBy(owner).build();
    await expect(repo.insert(collection)).rejects.toThrow();
    await database.pool.query(
      `insert into users (id, email, password_hash, created_at, updated_at)
       values ($1, 'owner@example.com', 'hash', now(), now())`,
      [owner],
    );
    await repo.insert(collection);
    await database.pool.query('delete from users where id = $1', [owner]);
    expect(await repo.findOwned(collection.id, owner)).toBeNull();
  });
});
