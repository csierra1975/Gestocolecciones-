/** Código de moneda ISO 4217 (EUR, USD, JPY...). */
export type CurrencyCode = string & { readonly __brand: 'CurrencyCode' };

export const DEFAULT_CURRENCY = 'EUR' as CurrencyCode;

const KNOWN_CURRENCIES: ReadonlySet<string> = new Set(Intl.supportedValuesOf('currency'));

/** Devuelve el código si es una moneda ISO 4217 conocida, o null. */
export function parseCurrency(value: string): CurrencyCode | null {
  return /^[A-Z]{3}$/.test(value) && KNOWN_CURRENCIES.has(value) ? (value as CurrencyCode) : null;
}
