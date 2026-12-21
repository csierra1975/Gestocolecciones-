/** Número de ítems por un valor (estado, clase, plataforma, nota de conservación...). */
export interface CountBy {
  /** null: ítems sin ese dato (sin plataforma, sin estado de conservación). */
  readonly key: string | null;
  readonly count: number;
}

/** Suma de importes en una moneda (la conversión a una sola va aparte: `ConvertedTotal`). */
export interface MoneyTotal {
  readonly currency: string;
  readonly amountMinor: number;
  /** Ítems que aportan a la suma (los que tienen el importe en esa moneda). */
  readonly items: number;
}

/** Agregados de una colección tal como los calcula el lado de lectura. */
export interface CollectionAggregates {
  readonly itemCount: number;
  /** Suma de cantidades (un ítem puede ser varias copias). */
  readonly unitCount: number;
  readonly byStatus: readonly CountBy[];
  readonly byKind: readonly CountBy[];
  readonly byPlatform: readonly CountBy[];
  readonly byGrade: readonly CountBy[];
  readonly spent: readonly MoneyTotal[];
  /** Totales de cada campo propio de tipo importe, por su clave. */
  readonly customMoney: Readonly<Record<string, readonly MoneyTotal[]>>;
  /** Altas por mes (`YYYY-MM`, UTC) desde la fecha pedida; solo los meses con altas. */
  readonly addedByMonth: readonly CountBy[];
}

export interface MonthCount {
  readonly month: string;
  readonly count: number;
}

/** Mes `YYYY-MM` (UTC) de una fecha. */
export const monthOf = (date: Date): string => date.toISOString().slice(0, 7);

/** Primer instante (UTC) del mes que está `monthsBack` meses antes del de `now`. */
export function startOfMonthsAgo(now: Date, monthsBack: number): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsBack, 1));
}

/** Serie continua de `months` meses hasta el de `now`, con ceros donde no hubo altas. */
export function fillMonths(counts: readonly CountBy[], now: Date, months: number): MonthCount[] {
  const byMonth = new Map(counts.map((c) => [c.key, c.count]));
  return Array.from({ length: months }, (_, i) => {
    const month = monthOf(startOfMonthsAgo(now, months - 1 - i));
    return { month, count: byMonth.get(month) ?? 0 };
  });
}

/** Ordena de más a menos y, a igualdad, por clave (los null al final). */
export function sortCounts(counts: Iterable<CountBy>): CountBy[] {
  return [...counts].sort(
    (a, b) =>
      b.count - a.count || (a.key === null ? 1 : b.key === null ? -1 : a.key.localeCompare(b.key)),
  );
}

/** Ordena los totales por moneda (código ISO), para que la respuesta sea estable. */
export const sortTotals = (totals: Iterable<MoneyTotal>): MoneyTotal[] =>
  [...totals].sort((a, b) => a.currency.localeCompare(b.currency));

/** Suma de varias monedas pasadas a una sola (ADR 075). */
export interface ConvertedTotal {
  readonly amountMinor: number;
  /** Ítems que aportan a la suma. */
  readonly items: number;
  /** Monedas que no se han podido convertir (sin tipo de referencia): quedan fuera. */
  readonly missingCurrencies: readonly string[];
}

/** Suma los totales por moneda ya convertidos (`converted[i]` es `totals[i]`, o null). */
export function sumConverted(
  totals: readonly MoneyTotal[],
  converted: readonly (number | null)[],
): ConvertedTotal {
  let amountMinor = 0;
  let items = 0;
  const missingCurrencies: string[] = [];
  totals.forEach((total, index) => {
    const value = converted[index];
    if (value === null || value === undefined) {
      missingCurrencies.push(total.currency);
      return;
    }
    amountMinor += value;
    items += total.items;
  });
  return { amountMinor, items, missingCurrencies };
}
