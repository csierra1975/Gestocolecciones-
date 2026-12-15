import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import { TARGET_COLLECTION, TARGET_OWNER } from '../../testing/fake-import-target.js';
import { importRepositoriesContract } from '../../testing/import-repositories.contract.js';
import { DrizzleBarcodeIndex } from './drizzle-barcode-index.js';
import { DrizzleExportJobRepository } from './drizzle-export-job-repository.js';
import { DrizzleImportJobRepository } from './drizzle-import-job-repository.js';

const database = connectTestDatabase();

afterAll(() => database.close());

importRepositoriesContract('PostgreSQL', async () => {
  await database.truncate();
  await database.pool.query(
    `insert into users (id, email, password_hash, created_at, updated_at)
     values ($1, 'ada@example.com', 'hash', now(), now())`,
    [TARGET_OWNER],
  );
  await database.pool.query(
    `insert into collections (id, owner_id, type_id, type_version, name, created_at, updated_at)
     values ($1, $2, 'videogames', 1, 'Juegos', now(), now())`,
    [TARGET_COLLECTION, TARGET_OWNER],
  );
  return {
    jobs: new DrizzleImportJobRepository(database.db),
    barcodes: new DrizzleBarcodeIndex(database.db),
    exports: new DrizzleExportJobRepository(database.db),
  };
});
