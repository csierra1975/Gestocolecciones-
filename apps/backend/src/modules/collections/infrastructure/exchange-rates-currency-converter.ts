import type { ConvertAmounts } from '../../exchange-rates/index.js';
import type {
  ConvertedAmounts,
  CurrencyConverter,
} from '../application/ports/currency-converter.js';

/** Conversión a través del caso de uso público de exchange-rates. */
export class ExchangeRatesCurrencyConverter implements CurrencyConverter {
  constructor(private readonly convertAmounts: ConvertAmounts) {}

  convert(
    to: string,
    amounts: readonly { readonly currency: string; readonly amountMinor: number }[],
  ): Promise<ConvertedAmounts | null> {
    return this.convertAmounts.execute({ to, amounts });
  }
}
