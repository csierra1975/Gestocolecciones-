import { ValidationError } from './domain-error.js';
import { parseCurrency, type CurrencyCode } from './currency.js';
import { err, ok, type Result } from './result.js';

/**
 * Importe en unidades mínimas de la moneda (céntimos, yenes...) como entero, más su código
 * ISO 4217. Nunca números con decimales.
 */
export class Money {
  private constructor(
    readonly amountMinor: number,
    readonly currency: CurrencyCode,
  ) {}

  static of(amountMinor: number, currency: string): Result<Money, ValidationError> {
    if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) {
      return err(new ValidationError([{ path: 'amountMinor', code: 'invalid_amount' }]));
    }
    const code = parseCurrency(currency);
    if (!code) {
      return err(new ValidationError([{ path: 'currency', code: 'invalid_currency' }]));
    }
    return ok(new Money(amountMinor, code));
  }

  equals(other: Money): boolean {
    return this.amountMinor === other.amountMinor && this.currency === other.currency;
  }
}
