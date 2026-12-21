import { convertMinor, crossRate, dailyRates, minorDigits, parseRate } from './daily-rates.js';

const ECB = {
  date: '2026-12-16',
  source: 'ecb',
  rates: [
    { currency: 'USD', rate: '1.0523' },
    { currency: 'JPY', rate: '162.45' },
    { currency: 'GBP', rate: '0.85733' },
  ],
};

const rates = () => {
  const result = dailyRates(ECB);
  if (!result.ok) throw new Error('tipos de prueba inválidos');
  return result.value;
};

describe('dailyRates', () => {
  it('acepta los tipos del BCE y los guarda como texto decimal exacto', () => {
    expect(Object.fromEntries(rates().perEur)).toEqual({
      USD: '1.0523',
      JPY: '162.45',
      GBP: '0.85733',
    });
  });

  it('normaliza los ceros de sobra', () => {
    const result = dailyRates({ ...ECB, rates: [{ currency: 'USD', rate: '1.0500000000' }] });
    expect(result.ok && result.value.perEur.get('USD' as never)).toBe('1.05');
  });

  it.each([
    ['una fecha inválida', { ...ECB, date: '16/12/2026' }, 'date'],
    [
      'una moneda desconocida',
      { ...ECB, rates: [{ currency: 'XYZ', rate: '1' }] },
      'rates.0.currency',
    ],
    ['el euro', { ...ECB, rates: [{ currency: 'EUR', rate: '1' }] }, 'rates.0.currency'],
    ['un tipo cero', { ...ECB, rates: [{ currency: 'USD', rate: '0' }] }, 'rates.0.rate'],
    ['un tipo negativo', { ...ECB, rates: [{ currency: 'USD', rate: '-1.2' }] }, 'rates.0.rate'],
    [
      'un tipo en notación científica',
      { ...ECB, rates: [{ currency: 'USD', rate: '1e3' }] },
      'rates.0.rate',
    ],
    ['ningún tipo', { ...ECB, rates: [] }, 'rates'],
  ])('rechaza %s', (_, input, path) => {
    const result = dailyRates(input);
    expect(!result.ok && result.error.issues.map((i) => i.path)).toContain(path);
  });
});

describe('parseRate', () => {
  it('escala a 10 decimales sin coma flotante', () => {
    expect(parseRate('1.0523')).toBe(10_523_000_000n);
    expect(parseRate('162.45')).toBe(1_624_500_000_000n);
  });
});

describe('minorDigits', () => {
  it('sabe los decimales de cada moneda', () => {
    expect(minorDigits('EUR')).toBe(2);
    expect(minorDigits('JPY')).toBe(0);
  });
});

describe('convertMinor', () => {
  it('no toca un importe que ya está en la moneda de destino', () => {
    expect(convertMinor(rates(), 1234, 'XYZ', 'XYZ')).toBe(1234);
  });

  it('convierte desde y hacia el euro, redondeando a la unidad mínima', () => {
    // 15,00 $ / 1,0523 = 14,2545... €
    expect(convertMinor(rates(), 1500, 'USD', 'EUR')).toBe(1425);
    // 20,00 € × 1,0523 = 21,046 $
    expect(convertMinor(rates(), 2000, 'EUR', 'USD')).toBe(2105);
  });

  it('cruza dos monedas que no son el euro y respeta sus decimales', () => {
    // 1000 ¥ / 162,45 × 1,0523 = 6,4777... $
    expect(convertMinor(rates(), 1000, 'JPY', 'USD')).toBe(648);
    // 10,00 $ / 1,0523 × 162,45 = 1543,76... ¥
    expect(convertMinor(rates(), 1000, 'USD', 'JPY')).toBe(1544);
  });

  it('redondea la mitad hacia fuera del cero', () => {
    const half = dailyRates({ ...ECB, rates: [{ currency: 'USD', rate: '2' }] });
    if (!half.ok) throw new Error('tipos inválidos');
    expect(convertMinor(half.value, 1, 'USD', 'EUR')).toBe(1);
    expect(convertMinor(half.value, -1, 'USD', 'EUR')).toBe(-1);
  });

  it('sin tipo para alguna de las dos monedas no convierte', () => {
    expect(convertMinor(rates(), 1000, 'ARS', 'EUR')).toBeNull();
    expect(convertMinor(rates(), 1000, 'EUR', 'ARS')).toBeNull();
  });

  it('no pierde precisión con importes grandes', () => {
    expect(convertMinor(rates(), 9_000_000_000_000, 'EUR', 'JPY')).toBe(14_620_500_000_000);
  });
});

describe('crossRate', () => {
  it('dice cuánto vale una unidad de una moneda en otra', () => {
    expect(crossRate(rates(), 'USD', 'EUR')).toBe('0.95029934');
    expect(crossRate(rates(), 'EUR', 'USD')).toBe('1.0523');
    expect(crossRate(rates(), 'JPY', 'EUR')).toBe('0.00615574');
    expect(crossRate(rates(), 'ARS', 'EUR')).toBeNull();
  });
});
