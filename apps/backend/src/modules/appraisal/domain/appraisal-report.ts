/** Una línea del informe: un ítem tal como está declarado en la colección. */
export interface AppraisalLine {
  readonly title: string;
  readonly status: string;
  readonly quantity: number;
  readonly conditionGrade: string | null;
  /** Fecha de compra (AAAA-MM-DD). */
  readonly acquiredAt: string | null;
  readonly purchasePrice: { readonly amountMinor: number; readonly currency: string } | null;
  readonly purchasePlace: string | null;
}

export interface AppraisalTotal {
  readonly currency: string;
  readonly amountMinor: number;
}

/**
 * Informe de una colección para un seguro o una venta (ADR 053). Recoge lo que la persona ha
 * declarado (estado y precio de compra); no es una tasación profesional.
 */
export interface AppraisalReport {
  readonly collectionName: string;
  readonly generatedAt: Date;
  readonly lines: readonly AppraisalLine[];
  /** Lo pagado, sumado por moneda. */
  readonly totals: readonly AppraisalTotal[];
  readonly itemCount: number;
  readonly unitCount: number;
  /** El informe se cortó en el máximo de ítems. */
  readonly truncated: boolean;
}

/** Estados de un ítem que sigue en la colección (los que entran en un informe). */
export const REPORTED_STATUSES: readonly string[] = ['owned', 'lent'];

/** Suma lo pagado por moneda; cada ítem cuenta una vez por unidad. */
export function totalsOf(lines: readonly AppraisalLine[]): AppraisalTotal[] {
  const sums = new Map<string, number>();
  for (const line of lines) {
    if (!line.purchasePrice) continue;
    const { currency, amountMinor } = line.purchasePrice;
    sums.set(currency, (sums.get(currency) ?? 0) + amountMinor * line.quantity);
  }
  return [...sums.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amountMinor]) => ({ currency, amountMinor }));
}
