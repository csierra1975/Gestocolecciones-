import { InMemoryPlatformCatalog } from '../testing/in-memory-platform-catalog.js';
import { GAME_BOY, PS2, SWITCH } from '../testing/platform.fixtures.js';
import { FindPlatform } from './find-platform.use-case.js';
import { ListPlatforms } from './list-platforms.use-case.js';

describe('casos de uso de catalog', () => {
  const catalog = new InMemoryPlatformCatalog([SWITCH, PS2, GAME_BOY]);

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
});
