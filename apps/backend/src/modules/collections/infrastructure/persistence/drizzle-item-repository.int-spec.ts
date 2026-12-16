import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import {
  CONTRACT_ADA,
  CONTRACT_BOB,
  CONTRACT_COLLECTIONS,
  CONTRACT_ENTRY,
  itemReaderContract,
  itemRepositoryContract,
  purchaseSamplesContract,
} from '../../testing/item-repository.contract.js';
import { anItem } from '../../testing/item.builder.js';
import { DrizzleItemRepository } from './drizzle-item-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

async function seedOwners(): Promise<void> {
  await database.truncate();
  const owners = [CONTRACT_ADA, CONTRACT_BOB];
  for (const [i, owner] of owners.entries()) {
    await database.pool.query(
      `insert into users (id, email, password_hash, created_at, updated_at)
       values ($1, $2, 'hash', now(), now())`,
      [owner, `user${String(i)}@example.com`],
    );
    await database.pool.query(
      `insert into collections (id, owner_id, type_id, type_version, name, created_at, updated_at)
       values ($1, $2, 'videogames', 1, 'Juegos', now(), now())`,
      [CONTRACT_COLLECTIONS[i], owner],
    );
  }
}

itemRepositoryContract('drizzle', async () => {
  await seedOwners();
  return new DrizzleItemRepository(database.db);
});

itemReaderContract('drizzle', async () => {
  await seedOwners();
  const repo = new DrizzleItemRepository(database.db);
  return { repo, reader: repo };
});

purchaseSamplesContract('drizzle', async () => {
  await seedOwners();
  await database.pool.query(
    `insert into catalog_entries (id, type_id, kind, title, normalized_title)
     values ($1, 'videogames', 'game', 'Ico', 'ico')`,
    [CONTRACT_ENTRY],
  );
  const repo = new DrizzleItemRepository(database.db);
  return { repo, reader: repo };
});

describe('tabla items', () => {
  it('exige una plataforma del catálogo y se borra con su colección', async () => {
    await seedOwners();
    const repo = new DrizzleItemRepository(database.db);
    const [collection] = CONTRACT_COLLECTIONS;
    const ghost = anItem()
      .inCollection(collection)
      .ownedBy(CONTRACT_ADA)
      .with({ platformId: '01940000-0000-7000-8000-0000000fffff' })
      .build();
    await expect(repo.insert(ghost)).rejects.toThrow();
    const item = anItem().inCollection(collection).ownedBy(CONTRACT_ADA).build();
    await repo.insert(item);
    await database.pool.query('delete from collections where id = $1', [collection]);
    expect(await repo.findOwned(collection, item.id, CONTRACT_ADA)).toBeNull();
  });
});
