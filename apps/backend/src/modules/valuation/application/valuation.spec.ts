import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok } from '../../../shared-kernel/domain/result.js';
import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import type { PriceSample } from '../domain/market-estimate.js';
import type { ValuedItem } from '../domain/value-history.js';
import { InMemoryMarketSnapshotRepository } from '../testing/in-memory-market-snapshot-repository.js';
import type { MarketPriceProvider, ValuationItems } from './ports/valuation-ports.js';
import {
  GetCollectionValueHistory,
  GetItemMarketValue,
  TakeMarketSnapshots,
} from './valuation-use-cases.js';

const ENTRY = 'e1';
const PS2 = 'p-ps2';
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const provider = (source: 'community' | 'board', samples: PriceSample[]): MarketPriceProvider => ({
  source,
  samples: () => Promise.resolve(samples),
});
const paid = (owner: number, amountMinor: number): PriceSample => ({
  source: 'community',
  catalogEntryId: ENTRY,
  platformId: PS2,
  ownerId: `u${String(owner)}`,
  amountMinor,
  currency: 'EUR',
});

const item = (overrides: Partial<ValuedItem> = {}): ValuedItem => ({
  catalogEntryId: ENTRY,
  platformId: PS2,
  quantity: 1,
  held: true,
  paid: { amountMinor: 1000, currency: 'EUR' },
  since: new Date('2025-01-01T00:00:00Z'),
  ...overrides,
});

function setup(items: ValuedItem[] = [item()]) {
  // Miércoles: la instantánea es del lunes de esa semana.
  const clock = new FixedClock(new Date('2026-12-16T12:00:00Z'));
  const snapshots = new InMemoryMarketSnapshotRepository();
  const samples = Array.from({ length: 5 }, (_, i) => paid(i, 2000 + i * 100));
  const take = new TakeMarketSnapshots([provider('community', samples)], snapshots, clock);
  const source: ValuationItems = {
    collection: (userId) =>
      Promise.resolve(
        userId === 'ada'
          ? ok({ currency: 'EUR', items })
          : err(new NotFoundError('collection_not_found')),
      ),
    item: (userId) =>
      Promise.resolve(
        userId === 'ada' && items[0]
          ? ok({ currency: 'EUR', item: items[0] })
          : err(new NotFoundError('item_not_found')),
      ),
  };
  return {
    clock,
    take,
    itemValue: new GetItemMarketValue(source, snapshots, clock),
    history: new GetCollectionValueHistory(source, snapshots, clock),
  };
}

describe('valor de mercado', () => {
  it('toma la instantánea de la semana y la rehace sin duplicarla', async () => {
    const f = setup();
    expect(await f.take.execute()).toBe(2);
    expect(await f.take.execute()).toBe(2);
    const value = await f.itemValue.execute({ userId: 'ada', collectionId: 'c', itemId: 'i' });
    if (!value.ok) throw new Error('esperaba valor');
    expect(value.value.history).toEqual([
      { takenAt: new Date('2026-12-14T00:00:00Z'), valueMinor: 2200 },
    ]);
    expect(value.value.estimate).toMatchObject({
      scope: 'platform',
      sampleSize: 5,
      sources: { community: 5, board: 0 },
    });
  });

  it('sin ficha del catálogo no hay estimación', async () => {
    const f = setup([item({ catalogEntryId: null })]);
    await f.take.execute();
    const value = await f.itemValue.execute({ userId: 'ada', collectionId: 'c', itemId: 'i' });
    expect(value.ok && value.value).toEqual({
      catalogued: false,
      currency: 'EUR',
      estimate: null,
      history: [],
    });
  });

  it('da la evolución de la colección frente a lo pagado, semana a semana', async () => {
    const f = setup([item({ quantity: 2 }), item({ held: false }), item({ catalogEntryId: null })]);
    await f.take.execute();
    f.clock.advance(WEEK_MS);
    await f.take.execute();
    const history = await f.history.execute({ userId: 'ada', collectionId: 'c' });
    if (!history.ok) throw new Error('esperaba histórico');
    expect(history.value).toMatchObject({ currency: 'EUR', heldItems: 2, cataloguedItems: 1 });
    expect(history.value.points).toEqual([
      expect.objectContaining({ valueMinor: 4400, paidMinor: 2000, valuedItems: 1 }),
      expect.objectContaining({ valueMinor: 4400, paidMinor: 2000, valuedItems: 1 }),
    ]);
  });

  it('lo ajeno no existe', async () => {
    const f = setup();
    expect((await f.history.execute({ userId: 'bob', collectionId: 'c' })).ok).toBe(false);
    expect((await f.itemValue.execute({ userId: 'bob', collectionId: 'c', itemId: 'i' })).ok).toBe(
      false,
    );
  });
});
