import { DEFAULT_CURRENCY, parseCurrency } from './currency.js';

describe('CurrencyCode', () => {
  it('acepta monedas ISO 4217 conocidas', () => {
    expect(parseCurrency('EUR')).toBe('EUR');
    expect(parseCurrency('JPY')).toBe('JPY');
    expect(DEFAULT_CURRENCY).toBe('EUR');
  });

  it.each(['eur', 'EURO', 'XXZ', ''])('rechaza %j', (value) => {
    expect(parseCurrency(value)).toBeNull();
  });
});
