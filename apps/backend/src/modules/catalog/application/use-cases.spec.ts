import { InMemoryPlatformCatalog } from '../testing/in-memory-platform-catalog.js';
import { GAME_BOY, PS2, SWITCH } from '../testing/platform.fixtures.js';
import { FindPlatformExternalId } from './find-platform-external-id.use-case.js';
import { FindPlatform } from './find-platform.use-case.js';
import { ListPlatforms } from './list-platforms.use-case.js';
import { ResolveExternalPlatforms } from './resolve-external-platforms.use-case.js';

describe('casos de uso de catalog', () => {
  const catalog = new InMemoryPlatformCatalog([SWITCH, PS2, GAME_BOY], {
    igdb: { [PS2.id]: '8', [SWITCH.id]: '130' },
  });

  it('lista las plataformas ordenadas', async () => {
    const list = await new ListPlatforms(catalog).execute();
    expect(list.map((p) => p.slug)).toEqual(['gb', 'switch', 'ps2']);
  });

  it('encuentra una plataforma o devuelve platform_not_found', async () => {
    const find = new FindPlatform(catalog);
    const found = await find.execute({ platformId: PS2.id });
    expect(found.ok && found.value).toEqual(PS2);
    const missing = await find.execute({ platformId: 'nope' });
    expect(!missing.ok && missing.error.code).toBe('platform_not_found');
  });

  it('traduce plataformas a ids de un proveedor y al revés', async () => {
    expect(await new FindPlatformExternalId(catalog).execute('igdb', PS2.id)).toBe('8');
    expect(await new ResolveExternalPlatforms(catalog).execute('igdb', ['130', '1'])).toEqual([
      SWITCH.id,
    ]);
  });
});
