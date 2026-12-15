import { FakeMetadataProvider } from '../testing/fake-metadata-provider.js';
import { ICO, SHADOW_OF_THE_COLOSSUS } from '../testing/game.fixtures.js';
import type {
  CatalogSnapshot,
  RefreshableCatalog,
  StaleCatalogEntry,
} from './ports/refreshable-catalog.js';
import { MetadataProviderChain } from './metadata-provider-chain.js';
import { RefreshCatalogEntries } from './refresh-catalog-entries.use-case.js';

class FakeCatalog implements RefreshableCatalog {
  readonly refreshed = new Map<string, CatalogSnapshot | null>();
  readonly asked: { maxAgeDays: number; limit: number }[] = [];

  constructor(private readonly stale: StaleCatalogEntry[]) {}

  listStale(maxAgeDays: number, limit: number): Promise<StaleCatalogEntry[]> {
    this.asked.push({ maxAgeDays, limit });
    return Promise.resolve(this.stale.slice(0, limit));
  }

  refresh(entryId: string, snapshot: CatalogSnapshot | null): Promise<void> {
    this.refreshed.set(entryId, snapshot);
    return Promise.resolve();
  }
}

const options = { maxAgeDays: 30, batchSize: 10 };
const igdbEntry = (id: string, externalId: string): StaleCatalogEntry => ({
  id,
  refs: [{ provider: 'igdb', externalId }],
});

describe('RefreshCatalogEntries', () => {
  it('pide al proveedor las fichas antiguas y guarda lo que da hoy', async () => {
    const provider = new FakeMetadataProvider(undefined, 'igdb');
    const catalog = new FakeCatalog([
      igdbEntry('e1', SHADOW_OF_THE_COLOSSUS.externalId),
      igdbEntry('e2', '424242'),
      { id: 'e3', refs: [{ provider: 'rawg', externalId: 'ico' }] },
    ]);

    const chain = new MetadataProviderChain([provider]);
    const summary = await new RefreshCatalogEntries(catalog, chain, options).execute();

    expect(summary).toEqual({ refreshed: 1, missing: 1, skipped: 1, deferred: 0 });
    expect(catalog.asked).toEqual([{ maxAgeDays: 30, limit: 10 }]);
    expect(catalog.refreshed.get('e1')).toMatchObject({
      provider: 'igdb',
      title: SHADOW_OF_THE_COLOSSUS.title,
      data: { developers: SHADOW_OF_THE_COLOSSUS.developers },
    });
    expect(catalog.refreshed.get('e2')).toBeNull();
    expect(catalog.refreshed.has('e3')).toBe(false);
  });

  it('deja de llamar a un proveedor caído en la pasada, sin tocar sus fichas', async () => {
    const provider = new FakeMetadataProvider(undefined, 'igdb');
    provider.failing = true;
    const catalog = new FakeCatalog([
      igdbEntry('e1', SHADOW_OF_THE_COLOSSUS.externalId),
      igdbEntry('e2', ICO.externalId),
    ]);

    const chain = new MetadataProviderChain([provider]);
    const summary = await new RefreshCatalogEntries(catalog, chain, options).execute();

    expect(summary.deferred).toBe(2);
    expect(provider.calls).toHaveLength(1);
    expect(catalog.refreshed.size).toBe(0);
  });

  it('usa el primer proveedor de la cadena con el que la ficha tiene referencia', async () => {
    const igdb = new FakeMetadataProvider(undefined, 'igdb');
    igdb.failing = true;
    const rawg = new FakeMetadataProvider(undefined, 'rawg');
    const catalog = new FakeCatalog([
      igdbEntry('e1', SHADOW_OF_THE_COLOSSUS.externalId),
      {
        id: 'e2',
        refs: [
          { provider: 'rawg', externalId: ICO.externalId },
          { provider: 'igdb', externalId: ICO.externalId },
        ],
      },
      { id: 'e3', refs: [{ provider: 'rawg', externalId: SHADOW_OF_THE_COLOSSUS.externalId }] },
    ]);

    const summary = await new RefreshCatalogEntries(
      catalog,
      new MetadataProviderChain([igdb, rawg]),
      options,
    ).execute();

    // e1 solo está en IGDB (caído); e2 se pide a IGDB primero y, al estar caído, se aplaza;
    // e3 solo está en RAWG.
    expect(summary).toEqual({ refreshed: 1, missing: 0, skipped: 0, deferred: 2 });
    expect(igdb.calls).toEqual([`details:${SHADOW_OF_THE_COLOSSUS.externalId}`]);
    expect(catalog.refreshed.get('e3')).toMatchObject({ provider: 'rawg' });
  });
});
