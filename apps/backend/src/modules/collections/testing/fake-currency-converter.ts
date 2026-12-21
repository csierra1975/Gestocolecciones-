import type {
  ConvertedAmounts,
  CurrencyConverter,
} from '../application/ports/currency-converter.js';

/**
 * Conversor con tipos fijos: `rates` dice cuántas unidades mínimas de destino vale una
 * unidad mínima de cada moneda. Sin tipos (`null`) no convierte nada.
 */
export class FakeCurrencyConverter implements CurrencyConverter {
  constructor(
    private readonly rates: Readonly<Record<string, number>> | null = {},
    private readonly ratesDate = '2026-12-16',
  ) {}

  convert(
    to: string,
    amounts: readonly { readonly currency: string; readonly amountMinor: number }[],
  ): Promise<ConvertedAmounts | null> {
    const rates = this.rates;
    if (!rates) return Promise.resolve(null);
    const used = new Set<string>();
    const amountsMinor = amounts.map(({ currency, amountMinor }) => {
      if (currency === to) return amountMinor;
      const rate = rates[currency];
      if (rate === undefined) return null;
      used.add(currency);
      return Math.round(amountMinor * rate);
    });
    return Promise.resolve({
      ratesDate: this.ratesDate,
      source: 'ecb',
      rates: [...used].sort().map((currency) => ({ currency, rate: String(rates[currency]) })),
      amountsMinor,
    });
  }
}
