import { describe, expect, it } from 'vitest';
import { Wish } from './wish.js';

const NOW = new Date('2026-06-01T10:00:00.000Z');
const ENTRY = '00000000-0000-7000-8000-00000000e001';
const OTHER = '00000000-0000-7000-8000-00000000e002';

const wish = (overrides: Partial<Parameters<typeof Wish.create>[0]> = {}) => {
  const created = Wish.create({
    id: 'w1',
    ownerId: 'u1',
    title: 'Chrono Trigger',
    catalogEntryId: ENTRY,
    now: NOW,
    ...overrides,
  });
  if (!created.ok) throw new Error('setup');
  return created.value;
};

describe('Wish.create', () => {
  it('guarda el título y la nota en texto plano', () => {
    const w = wish({ title: '  Chrono\u0000   Trigger ', note: ' con caja\r\n ' });
    expect(w.toProps()).toMatchObject({ title: 'Chrono Trigger', note: 'con caja' });
  });

  it.each([
    [{ title: '   ' }, 'title', 'required'],
    [{ title: 'x'.repeat(121) }, 'title', 'too_long'],
    [{ title: 'mira https://tienda.test' }, 'title', 'links_not_allowed'],
    [{ note: 'x'.repeat(301) }, 'note', 'too_long'],
    [{ note: 'www.tienda.test' }, 'note', 'links_not_allowed'],
    [{ maxPrice: { amountMinor: -1, currency: 'EUR' } }, 'maxPrice.amountMinor', 'invalid_amount'],
    [{ maxPrice: { amountMinor: 100, currency: 'ZZZ' } }, 'maxPrice.currency', 'invalid_currency'],
  ])('rechaza %j', (overrides, path, code) => {
    const result = Wish.create({
      id: 'w1',
      ownerId: 'u1',
      title: 'Chrono Trigger',
      now: NOW,
      ...overrides,
    });
    expect(!result.ok && result.error.issues).toContainEqual({ path, code });
  });
});

describe('Wish.matches', () => {
  const ad = (over: Record<string, unknown> = {}) => ({
    type: 'sell',
    catalogEntryId: ENTRY,
    priceMinor: 4000,
    currency: 'EUR',
    ...over,
  });

  it('encaja con ventas y cambios de la misma ficha, no con compras ni con otras fichas', () => {
    const w = wish();
    expect(w.matches(ad())).toBe(true);
    expect(w.matches(ad({ type: 'swap', priceMinor: null, currency: null }))).toBe(true);
    expect(w.matches(ad({ type: 'buy' }))).toBe(false);
    expect(w.matches(ad({ catalogEntryId: OTHER }))).toBe(false);
    expect(w.matches(ad({ catalogEntryId: null }))).toBe(false);
  });

  it('un deseo sin ficha no avisa nunca', () => {
    expect(wish({ catalogEntryId: undefined }).matches(ad())).toBe(false);
  });

  it('con precio máximo, exige costar eso o menos en la misma moneda; «a convenir» encaja', () => {
    const w = wish({ maxPrice: { amountMinor: 4000, currency: 'EUR' } });
    expect(w.matches(ad({ priceMinor: 4000 }))).toBe(true);
    expect(w.matches(ad({ priceMinor: 4001 }))).toBe(false);
    expect(w.matches(ad({ priceMinor: 100, currency: 'USD' }))).toBe(false);
    expect(w.matches(ad({ priceMinor: null, currency: null }))).toBe(true);
  });
});
