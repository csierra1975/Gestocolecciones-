import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import { platformCatalogContract } from '../../testing/platform-catalog.contract.js';
import { DrizzlePlatformCatalog } from './drizzle-platform-catalog.js';

const database = connectTestDatabase();

afterAll(() => database.close());

// Las plataformas vienen del seed de la migración: el contrato no necesita insertarlas.
platformCatalogContract('drizzle', () => Promise.resolve(new DrizzlePlatformCatalog(database.db)));

describe('seed de plataformas', () => {
  it('trae las plataformas principales con slug único', async () => {
    const all = await new DrizzlePlatformCatalog(database.db).list();
    expect(all.length).toBeGreaterThanOrEqual(30);
    expect(new Set(all.map((p) => p.slug)).size).toBe(all.length);
  });
});
