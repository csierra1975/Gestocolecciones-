import {
  parseBoolean,
  parseDate,
  parseDecimal,
  parseInteger,
  parseList,
  parseMoney,
} from './cell-values.js';

describe('celdas de un CSV', () => {
  it('lee números con coma o punto decimal y separador de miles', () => {
    expect(parseDecimal('12.5')).toBe(12.5);
    expect(parseDecimal('12,5')).toBe(12.5);
    expect(parseDecimal('1.234,50 €')).toBe(1234.5);
    expect(parseDecimal('1,234.50')).toBe(1234.5);
    expect(parseDecimal('-3')).toBe(-3);
    for (const bad of ['', 'doce', '1.2.3,4,5', '12a', '.5', '5.']) {
      expect(parseDecimal(bad)).toBeUndefined();
    }
    expect(parseInteger('3')).toBe(3);
    expect(parseInteger('3,5')).toBeUndefined();
  });

  it('lee fechas ISO y españolas y descarta las imposibles', () => {
    expect(parseDate('2024-03-07')).toBe('2024-03-07');
    expect(parseDate('7/3/2024')).toBe('2024-03-07');
    expect(parseDate('07.03.2024')).toBe('2024-03-07');
    expect(parseDate('31/02/2024')).toBeUndefined();
    expect(parseDate('03/2024')).toBeUndefined();
    expect(parseDate('ayer')).toBeUndefined();
  });

  it('lee importes en unidades mínimas, con la moneda por defecto o la de la celda', () => {
    expect(parseMoney('12,50', 'EUR')).toEqual({ amountMinor: 1250, currency: 'EUR' });
    expect(parseMoney('1200 JPY', 'EUR')).toEqual({ amountMinor: 1200, currency: 'JPY' });
    expect(parseMoney('-1', 'EUR')).toBeUndefined();
    expect(parseMoney('10 ABC', 'EUR')).toBeUndefined();
  });

  it('un importe con grupos de tres cifras lleva separador de miles, no decimales', () => {
    const cents = (text: string) => parseMoney(text, 'EUR')?.amountMinor;
    expect(cents('1.200 €')).toBe(120_000);
    expect(cents('12.500')).toBe(1_250_000);
    expect(cents('1,200')).toBe(120_000);
    expect(cents('1.234.567')).toBe(123_456_700);
    expect(cents('1 200')).toBe(120_000);
    expect(cents('1.200,50')).toBe(120_050);
    expect(cents('1.20')).toBe(120);
    expect(cents('0,500')).toBe(50);
    expect(cents('1234.5')).toBe(123_450);
    expect(cents('1.200.50')).toBeUndefined();
    expect(parseMoney('1.200 USD', 'EUR')).toEqual({ amountMinor: 120_000, currency: 'USD' });
    // El dinar kuwaití sí tiene tres decimales.
    expect(parseMoney('1.200', 'KWD')).toEqual({ amountMinor: 1200, currency: 'KWD' });
  });

  it('lee booleanos en español o inglés y listas con barras', () => {
    expect(['sí', 'Si', 'yes', '1', 'x'].map(parseBoolean)).toEqual([true, true, true, true, true]);
    expect(['no', 'false', '0'].map(parseBoolean)).toEqual([false, false, false]);
    expect(parseBoolean('quizá')).toBeUndefined();
    expect(parseList(' es | en ||')).toEqual(['es', 'en']);
  });
});
