/** Importe en unidades mínimas (céntimos) más su moneda ISO 4217, como lo envía la API. */
export interface MinorMoney {
  readonly amountMinor: number;
  readonly currency: string;
}

/** Decimales de una moneda según ISO 4217 (EUR 2, JPY 0...). */
export const fractionDigits = (currency: string): number =>
  new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
    .maximumFractionDigits ?? 2;

/** 1250 EUR → 12.5 */
export const toMajorUnits = (money: MinorMoney): number =>
  money.amountMinor / 10 ** fractionDigits(money.currency);

/** 12.5 EUR → 1250 */
export const toMinorMoney = (amount: number, currency: string): MinorMoney => ({
  amountMinor: Math.round(amount * 10 ** fractionDigits(currency)),
  currency,
});

export const formatMoney = (money: MinorMoney, locale: string): string =>
  new Intl.NumberFormat(locale, { style: 'currency', currency: money.currency }).format(
    toMajorUnits(money),
  );
