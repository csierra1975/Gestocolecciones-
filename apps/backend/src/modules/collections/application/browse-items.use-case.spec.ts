import { Money } from '../../../shared-kernel/domain/money.js';
import type { Platform, WorkSummary } from '../../catalog/index.js';
import { createTypeRegistry, GetCollectionType } from '../../type-system/index.js';
import type { ItemProps } from '../domain/item.js';
import { aCollection } from '../testing/collection.builder.js';
import { FakeCurrencyConverter } from '../testing/fake-currency-converter.js';
import { InMemoryCollectionRepository } from '../testing/in-memory-collection-repository.js';
import { InMemoryItemRepository } from '../testing/in-memory-item-repository.js';
import { anItem } from '../testing/item.builder.js';
import { BrowseItems, type BrowseItemsQuery } from './browse-items.use-case.js';

const ADA = '00000000-0000-7000-8000-000000000001';
const BOB = '00000000-0000-7000-8000-000000000002';
const COLLECTION = '00000000-0000-7000-8000-00000000c001';
const platform = (id: string, name: string): Platform => ({
  id,
  slug: name.toLowerCase(),
  name,
  manufacturer: 'Varios',
  generation: null,
  platformType: 'console',
});
const PS2 = platform('01940000-0000-7000-8000-000000000202', 'PlayStation 2');
const SWITCH = platform('01940000-0000-7000-8000-000000000307', 'Nintendo Switch');
const ICO_WORK = '01940000-0000-7000-8000-00000000e001';

const money = (amount: number, currency: string): Money => {
  const value = Money.of(amount, currency);
  if (!value.ok) throw new Error('setup');
  return value.value;
};

async function fixture(rates: Record<string, number> | null = { USD: 0.5 }) {
  const collections = new InMemoryCollectionRepository();
  await collections.insert(aCollection().withId(COLLECTION).ownedBy(ADA).build());
  const works = new Map<string, WorkSummary>([
    [
      ICO_WORK,
      {
        id: ICO_WORK,
        coverUrl: 'https://images.igdb.com/ico.jpg',
        releaseYear: 2001,
        provider: 'igdb',
        facts: {},
      },
    ],
  ]);
  const items = new InMemoryItemRepository();
  const seeds: Partial<ItemProps>[] = [
    {
      title: 'Ico',
      catalogEntryId: ICO_WORK,
      platformId: PS2.id,
      purchasePrice: money(3000, 'EUR'),
    },
    { title: 'Zelda', platformId: SWITCH.id, purchasePrice: money(5000, 'USD') },
    { title: 'Cable', platformId: null, purchasePrice: money(100, 'ARS'), status: 'wishlist' },
  ];
  for (const [i, seed] of seeds.entries()) {
    await items.insert(
      anItem()
        .withId(`00000000-0000-7000-8000-0000000a000${String(i + 1)}`)
        .inCollection(COLLECTION)
        .ownedBy(ADA)
        .with({ createdAt: new Date(Date.UTC(2026, 0, i + 1)), ...seed })
        .build(),
    );
  }
  const browse = new BrowseItems(
    collections,
    new GetCollectionType(createTypeRegistry()),
    items,
    { execute: () => Promise.resolve([PS2, SWITCH]) },
    { execute: () => Promise.resolve(works) },
    new FakeCurrencyConverter(rates),
  );
  const run = (query: Partial<BrowseItemsQuery> = {}) =>
    browse.execute({
      userId: ADA,
      collectionId: COLLECTION,
      filters: {},
      sort: { field: 'createdAt', direction: 'desc' },
      groupBy: null,
      limit: 50,
      ...query,
    });
  const page = async (query: Partial<BrowseItemsQuery> = {}) => {
    const result = await run(query);
    if (!result.ok) throw new Error(result.error.code);
    return result.value;
  };
  const titles = async (query: Partial<BrowseItemsQuery>) =>
    (await page(query)).items.map(({ item }) => item.toProps().title);
  return { run, page, titles };
}

describe('BrowseItems', () => {
  it('da cada ítem con la portada, el año y el proveedor de su obra', async () => {
    const { page } = await fixture();
    const { items, groups, next } = await page();
    expect(items.map(({ item, work }) => [item.toProps().title, work?.releaseYear])).toEqual([
      ['Cable', undefined],
      ['Zelda', undefined],
      ['Ico', 2001],
    ]);
    expect(items[2]?.work).toMatchObject({
      coverUrl: 'https://images.igdb.com/ico.jpg',
      provider: 'igdb',
    });
    expect(groups).toEqual([]);
    expect(next).toBeNull();
  });

  it('ordena por valor en la moneda de la colección; sin tipo de cambio, al final', async () => {
    const { titles } = await fixture();
    // 50 USD son 25 EUR; para ARS no hay tipo.
    expect(await titles({ sort: { field: 'value', direction: 'desc' } })).toEqual([
      'Ico',
      'Zelda',
      'Cable',
    ]);
    expect(await titles({ sort: { field: 'value', direction: 'asc' } })).toEqual([
      'Zelda',
      'Ico',
      'Cable',
    ]);
  });

  it('sin ningún tipo de cambio, valora solo lo que ya está en la moneda de la colección', async () => {
    const { page } = await fixture(null);
    expect((await page({ groupBy: 'value' })).groups).toEqual([
      { key: '2500-5000', count: 1 },
      { key: 'none', count: 2 },
    ]);
  });

  it('agrupa por plataforma, respeta los filtros y pagina', async () => {
    const { page } = await fixture();
    const first = await page({ groupBy: 'platform', limit: 2 });
    expect(first.groups).toEqual([
      { key: SWITCH.id, count: 1 },
      { key: PS2.id, count: 1 },
      { key: 'none', count: 1 },
    ]);
    expect(first.items.map((i) => i.group)).toEqual([SWITCH.id, PS2.id]);
    if (!first.next) throw new Error('falta la página siguiente');
    const second = await page({ groupBy: 'platform', limit: 2, after: first.next });
    expect(second.items.map((i) => i.group)).toEqual(['none']);
    expect(second.next).toBeNull();

    const wishlist = await page({ groupBy: 'releaseYear', filters: { status: 'wishlist' } });
    expect(wishlist.groups).toEqual([{ key: 'none', count: 1 }]);
  });

  it('en las cartas da la expansión y el número, y agrupa por expansión', async () => {
    const collections = new InMemoryCollectionRepository();
    await collections.insert(
      aCollection().withId(COLLECTION).ownedBy(ADA).ofType('magic_cards').build(),
    );
    const items = new InMemoryItemRepository();
    for (const [i, catalogEntryId] of [ICO_WORK, null].entries()) {
      await items.insert(
        anItem()
          .withId(`00000000-0000-7000-8000-0000000a000${String(i + 1)}`)
          .inCollection(COLLECTION)
          .ownedBy(ADA)
          .with({ kind: 'card', catalogEntryId })
          .build(),
      );
    }
    const asked: (readonly string[] | undefined)[] = [];
    const browse = new BrowseItems(
      collections,
      new GetCollectionType(createTypeRegistry()),
      items,
      { execute: () => Promise.resolve([]) },
      {
        execute: ({ facts }) => {
          asked.push(facts);
          return Promise.resolve(
            new Map([
              [
                ICO_WORK,
                {
                  id: ICO_WORK,
                  coverUrl: null,
                  releaseYear: 2024,
                  provider: 'scryfall',
                  facts: { setName: 'Bloomburrow', collectorNumber: '1' },
                },
              ],
            ]),
          );
        },
      },
      new FakeCurrencyConverter(null),
    );

    const page = await browse.execute({
      userId: ADA,
      collectionId: COLLECTION,
      filters: {},
      sort: { field: 'createdAt', direction: 'desc' },
      groupBy: 'setName',
      limit: 10,
    });

    expect(page.ok && page.value.groups).toEqual([
      { key: 'Bloomburrow', count: 1 },
      { key: 'none', count: 1 },
    ]);
    expect(page.ok && page.value.items.map(({ subtitle }) => subtitle)).toEqual([
      'Bloomburrow · 1',
      null,
    ]);
    expect(asked).toEqual([['setName'], ['setName', 'collectorNumber']]);
  });

  it('agrupa por año de la obra', async () => {
    const { page } = await fixture();
    expect((await page({ groupBy: 'releaseYear' })).groups).toEqual([
      { key: '2001', count: 1 },
      { key: 'none', count: 2 },
    ]);
  });

  it('rechaza un cursor ajeno, filtros inválidos y colecciones de otra persona', async () => {
    const { run } = await fixture();
    const after = { value: 'x', id: '00000000-0000-7000-8000-0000000a0001' };
    const byDate = { sort: { field: 'createdAt', direction: 'desc' } } as const;
    const grouped = { ...after, value: '["owned","2026-01-01T00:00:00.000Z"]' };
    for (const cursor of [
      await run({ groupBy: 'status', after }),
      await run({ ...byDate, after }),
      await run({ ...byDate, after: grouped }),
    ]) {
      expect(!cursor.ok && cursor.error).toMatchObject({
        issues: [{ path: 'cursor', code: 'invalid_cursor' }],
      });
    }
    const filter = await run({ filters: { kind: 'book' } });
    expect(!filter.ok && filter.error.code).toBe('validation_failed');
    const foreign = await run({ userId: BOB });
    expect(!foreign.ok && foreign.error.code).toBe('collection_not_found');
    const missing = await run({ collectionId: '00000000-0000-7000-8000-00000000c009' });
    expect(!missing.ok && missing.error.code).toBe('collection_not_found');
  });
});
