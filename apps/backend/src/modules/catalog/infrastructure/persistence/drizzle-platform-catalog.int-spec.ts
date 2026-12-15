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

  it('cada proveedor tiene un id distinto por plataforma (IGDB y RAWG)', async () => {
    const catalog = new DrizzlePlatformCatalog(database.db);
    const all = await catalog.list();
    for (const provider of ['igdb', 'rawg']) {
      const ids = (await Promise.all(all.map((p) => catalog.externalIdOf(provider, p.id)))).filter(
        (id): id is string => id !== null,
      );
      expect(ids.length).toBeGreaterThanOrEqual(30);
      expect(new Set(ids).size).toBe(ids.length);
    }
    const ps2 = all.find((p) => p.slug === 'ps2');
    expect(await catalog.externalIdOf('rawg', ps2?.id ?? '')).toBe('15');
  });
});
