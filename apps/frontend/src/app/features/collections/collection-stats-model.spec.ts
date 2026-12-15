import type { CollectionStats } from '../../data-access/api/generated/models/collection-stats';
import { monthLabel, statsView } from './collection-stats-model';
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
