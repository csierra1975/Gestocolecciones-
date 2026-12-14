import { Money } from './money.js';

describe('Money', () => {
  it('guarda enteros en unidades mínimas con su moneda', () => {
    const money = Money.of(1999, 'EUR');
    expect(money.ok && [money.value.amountMinor, money.value.currency]).toEqual([1999, 'EUR']);
  });

  it.each([
    [19.99, 'EUR', 'amountMinor'],
    [-1, 'EUR', 'amountMinor'],
    [Number.MAX_SAFE_INTEGER + 1, 'EUR', 'amountMinor'],
    [100, 'eur', 'currency'],
  ])('rechaza %d %s', (amount, currency, path) => {
    const money = Money.of(amount, currency);
    expect(!money.ok && money.error.issues[0]?.path).toBe(path);
  });

  it('compara por valor', () => {
    const a = Money.of(100, 'EUR');
    const b = Money.of(100, 'EUR');
    const c = Money.of(100, 'USD');
    if (!a.ok || !b.ok || !c.ok) throw new Error('setup');
    expect(a.value.equals(b.value)).toBe(true);
    expect(a.value.equals(c.value)).toBe(false);
  });
});
