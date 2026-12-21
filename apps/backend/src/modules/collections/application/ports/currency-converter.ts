/** Importes convertidos a una moneda con los tipos de un día (ADR 069). */
export interface ConvertedAmounts {
  readonly ratesDate: string;
  readonly source: string;
  /** Cuánto vale 1 unidad de cada moneda de origen en la de destino (el tipo usado). */
  readonly rates: readonly { readonly currency: string; readonly rate: string }[];
  /** Cada importe convertido, en el mismo orden; null si esa moneda no tiene tipo. */
  readonly amountsMinor: readonly (number | null)[];
}

/** Conversión de importes a otra moneda (la da el módulo exchange-rates). */
export interface CurrencyConverter {
  /** null si no hay tipos con los que convertir a esa moneda. */
  convert(
    to: string,
    amounts: readonly { readonly currency: string; readonly amountMinor: number }[],
  ): Promise<ConvertedAmounts | null>;
}

export const CURRENCY_CONVERTER = Symbol('CurrencyConverter');
