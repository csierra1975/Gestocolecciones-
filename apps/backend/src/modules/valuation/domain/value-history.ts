import { WEEK_MS, type MarketEstimate } from './market-estimate.js';

/** Instantánea semanal de una estimación (ADR 062). */
export interface MarketSnapshot extends MarketEstimate {
  readonly takenAt: Date;
}

/** Lo que importa de un ítem propio para valorarlo. */
export interface ValuedItem {
  readonly catalogEntryId: string | null;
  readonly platformId: string | null;
  readonly quantity: number;
  /** Solo cuenta lo que se tiene: en propiedad o prestado. */
  readonly held: boolean;
  /** Precio por unidad que pagó la persona. */
  readonly paid: { readonly amountMinor: number; readonly currency: string } | null;
  /** Desde cuándo lo tiene: fecha de compra o, si no, de alta. */
  readonly since: Date;
}

export interface ValuePoint {
  readonly takenAt: Date;
  readonly valueMinor: number;
  /** Lo pagado por los mismos ítems valorados, en la misma moneda. */
  readonly paidMinor: number;
  readonly valuedItems: number;
}

/** La estimación de un ítem: la de su plataforma si la hay; si no, la de la ficha. */
export function estimateFor(
  snapshots: readonly MarketSnapshot[],
  item: Pick<ValuedItem, 'catalogEntryId' | 'platformId'>,
): MarketSnapshot | null {
  if (!item.catalogEntryId) return null;
  const ofEntry = snapshots.filter((s) => s.catalogEntryId === item.catalogEntryId);
  return (
    (item.platformId ? ofEntry.find((s) => s.platformId === item.platformId) : undefined) ??
    ofEntry.find((s) => s.platformId === null) ??
    null
  );
}

/** Agrupa las instantáneas por semana, de la más antigua a la más reciente. */
export function byWeek(snapshots: readonly MarketSnapshot[]): [Date, MarketSnapshot[]][] {
  const weeks = new Map<number, MarketSnapshot[]>();
  for (const s of snapshots) {
    const key = s.takenAt.getTime();
    const week = weeks.get(key);
    if (week) week.push(s);
    else weeks.set(key, [s]);
  }
  return [...weeks.entries()].sort(([a], [b]) => a - b).map(([t, list]) => [new Date(t), list]);
}

/**
 * Valor de la colección cada semana frente a lo pagado: cuenta los ítems que ya se tenían
 * esa semana y tienen estimación en la moneda de la colección.
 */
export function valueHistory(
  items: readonly ValuedItem[],
  snapshots: readonly MarketSnapshot[],
  currency: string,
): ValuePoint[] {
  const inCurrency = snapshots.filter((s) => s.currency === currency);
  return byWeek(inCurrency).map(([takenAt, week]) => {
    const weekEnd = takenAt.getTime() + WEEK_MS;
    let valueMinor = 0;
    let paidMinor = 0;
    let valuedItems = 0;
    for (const item of items) {
      if (!item.held || item.since.getTime() >= weekEnd) continue;
      const estimate = estimateFor(week, item);
      if (!estimate) continue;
      valueMinor += estimate.valueMinor * item.quantity;
      if (item.paid?.currency === currency) paidMinor += item.paid.amountMinor * item.quantity;
      valuedItems += 1;
    }
    return { takenAt, valueMinor, paidMinor, valuedItems };
  });
}
