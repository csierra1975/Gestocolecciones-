import type { CollectionStats } from '../../data-access/api/generated/models/collection-stats';
import { dayLabel, monthLabel, rateLabel, statsView } from './collection-stats-model';
import { aCollection, PLATFORMS, PS2, VIDEOGAMES } from './collections.testing';

const STATS: CollectionStats = {
  itemCount: 3,
  unitCount: 4,
  byStatus: [
    { key: 'owned', count: 2 },
    { key: 'sold', count: 1 },
  ],
  byKind: [{ key: 'game', count: 3 }],
  byPlatform: [
    { key: PS2, count: 2 },
    { key: null, count: 1 },
  ],
  byGrade: [],
  spent: [
    { currency: 'EUR', amountMinor: 3550, items: 2 },
    { currency: 'JPY', amountMinor: 1200, items: 1 },
  ],
  customMoney: [
    { key: 'cf_value001', totals: [{ currency: 'EUR', amountMinor: 9000, items: 1 }] },
    { key: 'cf_gone0001', totals: [{ currency: 'EUR', amountMinor: 100, items: 1 }] },
  ],
  addedByMonth: [
    { month: '2026-11', count: 0 },
    { month: '2026-12', count: 4 },
  ],
  converted: null,
};

const collection = aCollection({
  customFields: [
    { key: 'cf_value001', label: 'Tasación', dataType: 'money', required: false, public: false },
  ],
});

describe('statsView', () => {
  const view = statsView({
    stats: STATS,
    collection,
    type: VIDEOGAMES,
    platforms: PLATFORMS,
    locale: 'es',
  });

  it('formatea el gasto por moneda y los campos de dinero que siguen existiendo', () => {
    const nbsp = (text: string) => text.replace(/\s/gu, ' ');
    expect(view.money.map((tile) => [tile.label, tile.literal])).toEqual([
      ['stats.spent', false],
      ['Tasación', true],
    ]);
    expect(view.money[0]?.amounts.map(nbsp)).toEqual(['35,50 €', '1200 JPY']);
    expect(view.money[1]?.amounts.map(nbsp)).toEqual(['90,00 €']);
    expect(view.money.map((tile) => tile.total)).toEqual([null, null]);
    expect(view.conversion).toBeNull();
  });

  it('suma en la moneda de la colección lo que mezcla monedas y dice con qué tipos', () => {
    const nbsp = (text: string) => text.replace(/\s/gu, ' ');
    const converted = statsView({
      stats: {
        ...STATS,
        spent: [...STATS.spent, { currency: 'ARS', amountMinor: 900, items: 1 }],
        converted: {
          currency: 'EUR',
          ratesDate: '2026-12-16',
          source: 'ecb',
          rates: [{ currency: 'JPY', rate: '0.00615574' }],
          spent: { amountMinor: 3624, items: 3, missingCurrencies: ['ARS'] },
          customMoney: [
            { key: 'cf_value001', total: { amountMinor: 9000, items: 1, missingCurrencies: [] } },
          ],
        },
      },
      collection,
      type: VIDEOGAMES,
      platforms: PLATFORMS,
      locale: 'es',
    });

    // La tasación ya está toda en euros: no hace falta repetir el total.
    expect(converted.money.map((tile) => tile.total && nbsp(tile.total))).toEqual([
      '36,24 €',
      null,
    ]);
    expect(converted.conversion).toEqual({
      noteKey: 'stats.conversion.ecb',
      date: '16 de diciembre de 2026',
      rates: [rateLabel('JPY', '0.00615574', 'EUR', 'es')],
      missing: ['ARS'],
    });
  });

  it('escribe el tipo usado y la fecha en el idioma activo', () => {
    expect(rateLabel('USD', '0.95029934', 'EUR', 'en')).toBe('$1 = €0.950299');
    expect(dayLabel('2026-12-16', 'en')).toBe('December 16, 2026');
  });

  it('etiqueta cada barra y la escala respecto a la más larga', () => {
    const platform = view.breakdowns.find((b) => b.id === 'platform');
    expect(platform?.bars).toEqual([
      { label: 'PlayStation 2', literal: true, count: 2, percent: 100 },
      { label: 'stats.noPlatform', literal: false, count: 1, percent: 50 },
    ]);
    expect(view.breakdowns.find((b) => b.id === 'kind')?.bars[0]?.label).toBe(
      'collectionTypes.videogames.kinds.game',
    );
    expect(view.breakdowns.map((b) => b.id)).toEqual(['status', 'kind', 'platform']);
  });

  it('nombra los meses en el idioma activo, en UTC', () => {
    expect(view.months.map((m) => [m.count, m.percent])).toEqual([
      [0, 0],
      [4, 100],
    ]);
    expect(monthLabel('2026-01', 'en')).toBe('Jan 2026');
  });
});
