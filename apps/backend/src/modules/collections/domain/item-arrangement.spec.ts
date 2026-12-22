import { arrangeItems, type ArrangeableItem, type ItemArrangement } from './item-arrangement.js';
import type { ItemCursor } from './item-specification.js';

const PS2 = { id: 'p-ps2', name: 'PlayStation 2' };
const NES = { id: 'p-nes', name: 'NES' };
const day = (n: number) => new Date(Date.UTC(2026, 0, n));

const item = (id: string, overrides: Partial<ArrangeableItem> = {}): ArrangeableItem => ({
  id,
  title: id,
  createdAt: day(1),
  updatedAt: day(1),
  status: 'owned',
  platform: null,
  releaseYear: null,
  setName: null,
  author: null,
  valueMinor: null,
  ...overrides,
});

const ITEMS = [
  item('a', {
    title: 'Ótelo',
    platform: PS2,
    releaseYear: 2001,
    valueMinor: 999,
    createdAt: day(1),
  }),
  item('b', {
    title: 'Ico',
    platform: NES,
    releaseYear: 1990,
    valueMinor: 1000,
    createdAt: day(2),
  }),
  item('c', { title: 'Zelda', status: 'wishlist', createdAt: day(3) }),
  item('d', {
    title: 'Pac',
    platform: PS2,
    releaseYear: 2001,
    valueMinor: 90000,
    createdAt: day(4),
  }),
  item('e', { title: 'Abe', status: 'sold', valueMinor: 0, createdAt: day(5) }),
];

const by = (
  field: ItemArrangement['sort']['field'],
  direction: 'asc' | 'desc',
  groupBy: ItemArrangement['groupBy'] = null,
): ItemArrangement => ({ sort: { field, direction }, groupBy });

const arrange = (arrangement: ItemArrangement, limit = 50, after?: ItemCursor) => {
  const page = arrangeItems(ITEMS, arrangement, { limit, ...(after ? { after } : {}) });
  if (!page) throw new Error('cursor inválido');
  return page;
};
const ids = (arrangement: ItemArrangement) =>
  arrange(arrangement)
    .entries.map((e) => e.id)
    .join('');

describe('arrangeItems', () => {
  it('ordena por cualquier dato y deja al final lo que no lo tiene, en los dos sentidos', () => {
    expect(ids(by('value', 'asc'))).toBe('eabdc');
    expect(ids(by('value', 'desc'))).toBe('dbaec');
    expect(ids(by('releaseYear', 'asc'))).toBe('badce');
    expect(ids(by('platform', 'asc'))).toBe('badce');
    expect(ids(by('status', 'asc'))).toBe('abdce');
    expect(ids(by('title', 'asc', null))).toBe('ebadc');
    expect(ids(by('updatedAt', 'asc'))).toBe('abcde');
  });

  it('agrupa y ordena dentro de cada grupo', () => {
    const page = arrange(by('createdAt', 'desc', 'platform'));
    expect(page.entries).toEqual([
      { id: 'b', group: 'p-nes' },
      { id: 'd', group: 'p-ps2' },
      { id: 'a', group: 'p-ps2' },
      { id: 'e', group: 'none' },
      { id: 'c', group: 'none' },
    ]);
    expect(page.groups).toEqual([
      { key: 'p-nes', count: 1 },
      { key: 'p-ps2', count: 2 },
      { key: 'none', count: 2 },
    ]);
  });

  it('los grupos siguen su orden natural, o el pedido si se ordena por el mismo dato', () => {
    const keys = (a: ItemArrangement) => arrange(a).groups.map((g) => g.key);
    expect(keys(by('title', 'asc', 'releaseYear'))).toEqual(['2001', '1990', 'none']);
    expect(keys(by('releaseYear', 'asc', 'releaseYear'))).toEqual(['1990', '2001', 'none']);
    expect(keys(by('title', 'asc', 'status'))).toEqual(['owned', 'wishlist', 'sold']);
  });

  it('agrupa por expansión, en orden alfabético, sin mezclar nombres parecidos', () => {
    const cards = ['Jungla', 'Base', null, 'base'].map((setName, i) => ({
      id: String(i),
      title: 'Pikachu',
      createdAt: new Date(0),
      updatedAt: new Date(0),
      status: 'owned' as const,
      platform: null,
      releaseYear: null,
      setName,
      author: null,
      valueMinor: null,
    }));
    const page = arrangeItems(cards, by('title', 'asc', 'setName'), { limit: 10 });
    expect(page?.groups.map((g) => g.key).toSorted()).toEqual(['Base', 'Jungla', 'base', 'none']);
    expect(page?.groups.slice(2).map((g) => g.key)).toEqual(['Jungla', 'none']);
  });

  it('agrupa por autor, y lo que no lo tiene va al final', () => {
    const books = [item('1'), item('2', { author: 'Zafón' }), item('3', { author: 'Ángela' })];
    const page = arrangeItems(books, by('title', 'asc', 'authors'), { limit: 10 });
    expect(page?.entries).toEqual([
      { id: '3', group: 'Ángela' },
      { id: '2', group: 'Zafón' },
      { id: '1', group: 'none' },
    ]);
  });

  it('agrupa el valor por tramos, con cada límite en el tramo que empieza', () => {
    expect(arrange(by('title', 'asc', 'value')).groups).toEqual([
      { key: '25000-', count: 1 },
      { key: '1000-2500', count: 1 },
      { key: '0-1000', count: 2 },
      { key: 'none', count: 1 },
    ]);
  });

  it('pagina sin saltos ni repeticiones y con los grupos completos en cada página', () => {
    const arrangement = by('createdAt', 'desc', 'platform');
    const seen: string[] = [];
    let after: ItemCursor | undefined;
    for (let guard = 0; guard < 10; guard++) {
      const page = arrange(arrangement, 2, after);
      expect(page.groups).toHaveLength(3);
      seen.push(...page.entries.map((e) => e.id));
      if (!page.next) break;
      after = page.next;
    }
    expect(seen.join('')).toBe('bdaec');
  });

  it.each(['no-json', '{}', '[1]', '[{},1]'])('rechaza un cursor que no es suyo (%s)', (value) => {
    expect(
      arrangeItems(ITEMS, by('value', 'asc'), { limit: 2, after: { value, id: 'a' } }),
    ).toBeNull();
  });
});
