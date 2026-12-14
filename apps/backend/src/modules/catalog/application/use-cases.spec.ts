import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import { InMemoryCatalogEntryRepository } from '../testing/in-memory-catalog-entry-repository.js';
import { InMemoryPlatformCatalog } from '../testing/in-memory-platform-catalog.js';
import { GAME_BOY, PS2, SWITCH } from '../testing/platform.fixtures.js';
import { FindPlatformExternalId } from './find-platform-external-id.use-case.js';
import { FindPlatform } from './find-platform.use-case.js';
import { GetCatalogEntry } from './get-catalog-entry.use-case.js';
import { ListStaleCatalogEntries } from './list-stale-catalog-entries.use-case.js';
import { RefreshCatalogEntry } from './refresh-catalog-entry.use-case.js';
import { ImportCatalogEntry } from './import-catalog-entry.use-case.js';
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

  it('importa una ficha una sola vez por obra del proveedor', async () => {
    const entries = new InMemoryCatalogEntryRepository();
    const importEntry = new ImportCatalogEntry(
      entries,
      new SequentialIdGenerator(),
      new FixedClock(),
    );
    const command = {
      typeId: 'videogames',
      kind: 'game',
      provider: 'igdb',
      externalId: '1972',
      url: 'https://www.igdb.com/games/shadow-of-the-colossus',
      title: 'Shadow of the Colossus',
      data: { genres: ['Adventure'] },
    };

    const first = await importEntry.execute(command);
    const second = await importEntry.execute({ ...command, title: 'Otro título' });

    expect(second.id).toBe(first.id);
    expect(first.referenceFor('igdb')?.url).toBe(command.url);
    expect(first.fetchedAt).toEqual(new FixedClock().now());
    expect(entries.entries.size).toBe(1);
  });

  it('lista las fichas sin consultar en N días, las refresca y las devuelve', async () => {
    const clock = new FixedClock();
    const entries = new InMemoryCatalogEntryRepository();
    const importEntry = new ImportCatalogEntry(entries, new SequentialIdGenerator(), clock);
    const entry = await importEntry.execute({
      typeId: 'videogames',
      kind: 'game',
      provider: 'igdb',
      externalId: '1972',
      url: null,
      title: 'Shadow of the Colossus',
      data: {},
    });
    const listStale = new ListStaleCatalogEntries(entries, clock);
    const refresh = new RefreshCatalogEntry(entries, clock);
    const get = new GetCatalogEntry(entries);

    expect(await listStale.execute({ maxAgeDays: 30, limit: 10 })).toHaveLength(0);
    clock.advance(31 * 24 * 60 * 60 * 1000);
    expect((await listStale.execute({ maxAgeDays: 30, limit: 10 })).map((e) => e.id)).toEqual([
      entry.id,
    ]);

    const done = await refresh.execute({
      entryId: entry.id,
      snapshot: { provider: 'igdb', title: 'SotC', url: null, data: { summary: 'Colosos.' } },
    });
    expect(done.ok).toBe(true);
    expect(await listStale.execute({ maxAgeDays: 30, limit: 10 })).toHaveLength(0);
    const found = await get.execute({ entryId: entry.id });
    expect(found.ok && found.value.data).toEqual({ summary: 'Colosos.' });

    const missing = await refresh.execute({ entryId: 'nope', snapshot: null });
    expect(!missing.ok && missing.error.code).toBe('catalog_entry_not_found');
    const notFound = await get.execute({ entryId: 'nope' });
    expect(!notFound.ok && notFound.error.code).toBe('catalog_entry_not_found');
  });
});
