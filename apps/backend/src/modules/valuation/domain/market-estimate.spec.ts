import {
  COMMUNITY_MIN_OWNERS,
  estimateMarket,
  median,
  weekStart,
  type PriceSample,
} from './market-estimate.js';
import {
  estimateFor,
  valueHistory,
  type MarketSnapshot,
  type ValuedItem,
} from './value-history.js';

const ENTRY = 'e1';
const PS2 = 'p-ps2';
const GC = 'p-gc';

const paid = (
  owner: number,
  amountMinor: number,
  platformId: string | null = PS2,
): PriceSample => ({
  source: 'community',
  catalogEntryId: ENTRY,
  platformId,
  ownerId: `u${String(owner)}`,
  amountMinor,
  currency: 'EUR',
});
const asked = (amountMinor: number, currency = 'EUR'): PriceSample => ({
  source: 'board',
  catalogEntryId: ENTRY,
  platformId: null,
  ownerId: 'seller',
  amountMinor,
  currency,
});

describe('estimateMarket', () => {
  it('calcula la mediana', () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 4])).toBe(3);
  });

  it('lo pagado solo cuenta con bastantes personas distintas', () => {
    const fewOwners = [1, 1, 2, 2, 3, 3, 4, 4].map((o, i) => paid(o, 1000 + i));
    expect(estimateMarket(fewOwners)).toEqual([]);

    const enough = Array.from({ length: COMMUNITY_MIN_OWNERS }, (_, i) => paid(i, 1000 * (i + 1)));
    expect(estimateMarket(enough)).toEqual([
      {
        catalogEntryId: ENTRY,
        platformId: null,
        currency: 'EUR',
        valueMinor: 3000,
        sampleSize: 5,
        sources: { community: 5, board: 0 },
      },
      expect.objectContaining({ platformId: PS2, valueMinor: 3000, sampleSize: 5 }),
    ]);
  });

  it('el tablón suma a la ficha pero no a una plataforma, y no mezcla monedas', () => {
    const samples = [
      ...Array.from({ length: 5 }, (_, i) => paid(i, 2000, i < 3 ? PS2 : GC)),
      asked(4000),
      asked(5000),
      asked(9000, 'USD'),
    ];
    const estimates = estimateMarket(samples);
    expect(estimates).toEqual([
      expect.objectContaining({
        platformId: null,
        currency: 'EUR',
        sampleSize: 7,
        sources: { community: 5, board: 2 },
      }),
    ]);
  });

  it('el tablón solo da estimación con datos mínimos', () => {
    expect(estimateMarket([asked(1000), asked(2000)])).toEqual([]);
    expect(estimateMarket([asked(1000), asked(2000), asked(9000)])).toEqual([
      expect.objectContaining({ valueMinor: 2000, sources: { community: 0, board: 3 } }),
    ]);
  });

  it('agrupa por semanas que empiezan el lunes en UTC', () => {
    expect(weekStart(new Date('2026-12-16T13:00:00Z')).toISOString()).toBe(
      '2026-12-14T00:00:00.000Z',
    );
    expect(weekStart(new Date('2026-12-14T00:00:00Z')).toISOString()).toBe(
      '2026-12-14T00:00:00.000Z',
    );
    expect(weekStart(new Date('2026-12-13T23:59:00Z')).toISOString()).toBe(
      '2026-12-07T00:00:00.000Z',
    );
  });
});

describe('valueHistory', () => {
  const W1 = new Date('2026-11-30T00:00:00Z');
  const W2 = new Date('2026-12-07T00:00:00Z');
  const snap = (takenAt: Date, platformId: string | null, valueMinor: number): MarketSnapshot => ({
    catalogEntryId: ENTRY,
    platformId,
    currency: 'EUR',
    valueMinor,
    sampleSize: 5,
    sources: { community: 5, board: 0 },
    takenAt,
  });
  const item = (overrides: Partial<ValuedItem> = {}): ValuedItem => ({
    catalogEntryId: ENTRY,
    platformId: PS2,
    quantity: 1,
    held: true,
    paid: { amountMinor: 1500, currency: 'EUR' },
    since: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  });

  it('prefiere la estimación de la plataforma del ítem', () => {
    const week = [snap(W1, null, 1000), snap(W1, PS2, 2000)];
    expect(estimateFor(week, item())?.valueMinor).toBe(2000);
    expect(estimateFor(week, item({ platformId: GC }))?.valueMinor).toBe(1000);
    expect(estimateFor(week, item({ catalogEntryId: null }))).toBeNull();
  });

  it('suma por semana lo que se tenía, con sus unidades, frente a lo pagado', () => {
    const items = [
      item({ quantity: 2 }),
      // Comprado durante la segunda semana: no cuenta en la primera.
      item({ since: new Date('2026-12-09T00:00:00Z'), paid: null }),
      item({ held: false }),
      item({ catalogEntryId: null }),
      item({ paid: { amountMinor: 9999, currency: 'USD' } }),
    ];
    const history = valueHistory(
      items,
      [snap(W2, null, 3000), snap(W1, null, 2000), { ...snap(W1, null, 1), currency: 'USD' }],
      'EUR',
    );
    expect(history).toEqual([
      { takenAt: W1, valueMinor: 2000 * 2 + 2000, paidMinor: 3000, valuedItems: 2 },
      { takenAt: W2, valueMinor: 3000 * 2 + 3000 + 3000, paidMinor: 3000, valuedItems: 3 },
    ]);
  });
});
