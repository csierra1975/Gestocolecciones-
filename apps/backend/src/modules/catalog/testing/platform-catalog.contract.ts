import type { PlatformCatalog } from '../application/ports/platform-catalog.js';
import { GAME_BOY, PS2, SWITCH } from './platform.fixtures.js';

/**
 * Contrato de PlatformCatalog. `setup` devuelve un catálogo que contiene, al menos, las
 * plataformas de platform.fixtures.ts con sus ids de IGDB (el adaptador real los tiene por
 * el seed: PS2 = 8, Switch = 130, Game Boy = 33).
 */
export function platformCatalogContract(name: string, setup: () => Promise<PlatformCatalog>) {
  describe(`PlatformCatalog (${name})`, () => {
    let catalog: PlatformCatalog;

    beforeEach(async () => {
      catalog = await setup();
    });

    it('encuentra una plataforma por id', async () => {
      expect(await catalog.findById(PS2.id)).toEqual(PS2);
    });

    it('devuelve null si no existe', async () => {
      expect(await catalog.findById('01940000-0000-7000-8000-0000000fffff')).toBeNull();
    });

    it('lista ordenado por fabricante, generación y nombre', async () => {
      const ids = (await catalog.list()).map((p) => p.id);
      expect(ids).toEqual(expect.arrayContaining([PS2.id, SWITCH.id, GAME_BOY.id]));
      expect(ids.indexOf(GAME_BOY.id)).toBeLessThan(ids.indexOf(SWITCH.id));
    });

    it('traduce una plataforma a su id en un proveedor', async () => {
      expect(await catalog.externalIdOf('igdb', PS2.id)).toBe('8');
      expect(await catalog.externalIdOf('proveedor-desconocido', PS2.id)).toBeNull();
    });

    it('traduce ids de un proveedor a plataformas internas, en orden y sin desconocidos', async () => {
      expect(await catalog.idsFromExternal('igdb', ['130', '999999', '8'])).toEqual([
        SWITCH.id,
        PS2.id,
      ]);
      expect(await catalog.idsFromExternal('igdb', [])).toEqual([]);
    });
  });
}
