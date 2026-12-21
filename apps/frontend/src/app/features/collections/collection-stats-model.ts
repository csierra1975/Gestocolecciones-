import type { CollectionType } from '@gestocolecciones/contracts';
import type { Collection } from '../../data-access/api/generated/models/collection';
import type { CollectionStats } from '../../data-access/api/generated/models/collection-stats';
import type { Platform } from '../../data-access/collections/collections-api.service';
import { formatMoney } from '../../shared/format/money';

/** Una barra de un desglose: etiqueta (clave de traducción o texto literal), recuento y anchura. */
export interface StatBar {
  readonly label: string;
  /** `true` si `label` es texto de la persona o del catálogo y no una clave de traducción. */
  readonly literal: boolean;
  readonly count: number;
  /** Porcentaje respecto a la barra más larga del desglose (0-100). */
  readonly percent: number;
}

/** Un desglose con título; vacío si la colección no tiene datos para él. */
export interface StatBreakdown {
  readonly id: 'status' | 'kind' | 'platform' | 'grade';
  readonly titleKey: string;
  readonly bars: readonly StatBar[];
}

/** Una cifra destacada: importes ya formateados, uno por moneda. */
export interface MoneyTile {
  readonly label: string;
  readonly literal: boolean;
  readonly amounts: readonly string[];
  /**
   * Todo sumado en la moneda de la colección, si hay importes en otras monedas y tipos con
   * los que convertirlos; null si no hace falta o no se puede.
   */
  readonly total: string | null;
}

/** Con qué tipos se han convertido los totales (para enseñarlo junto a ellos). */
export interface ConversionNote {
  /** Clave de traducción según la fuente de los tipos; recibe `date`. */
  readonly noteKey: string;
  readonly date: string;
  /** "1 US$ = 0,950299 €", uno por moneda convertida. */
  readonly rates: readonly string[];
  /** Monedas sin tipo de referencia, que quedan fuera de los totales. */
  readonly missing: readonly string[];
}

export interface MonthBar {
  readonly month: string;
  readonly label: string;
  readonly count: number;
  readonly percent: number;
}

export interface StatsView {
  readonly itemCount: number;
  readonly unitCount: number;
  readonly money: readonly MoneyTile[];
  readonly conversion: ConversionNote | null;
  readonly breakdowns: readonly StatBreakdown[];
  readonly months: readonly MonthBar[];
}

export interface StatsContext {
  readonly stats: CollectionStats;
  readonly collection: Collection;
  readonly type: CollectionType;
  readonly platforms: readonly Platform[];
  readonly locale: string;
}

type Count = CollectionStats['byStatus'][number];

const percentOf = (count: number, max: number): number =>
  max > 0 ? Math.round((count / max) * 1000) / 10 : 0;

function toBars(
  counts: readonly Count[],
  labelOf: (key: string | null) => { label: string; literal: boolean },
): StatBar[] {
  const max = Math.max(0, ...counts.map((c) => c.count));
  return counts.map((c) => ({
    ...labelOf(c.key),
    count: c.count,
    percent: percentOf(c.count, max),
  }));
}

const key = (label: string) => ({ label, literal: false });
const text = (label: string) => ({ label, literal: true });

/** "2026-03" → "mar 2026" en el idioma activo (el mes es UTC, como lo agrupa la API). */
export function monthLabel(month: string, locale: string): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

const CONVERSION_NOTES: Readonly<Record<string, string>> = { ecb: 'stats.conversion.ecb' };

/** "2026-12-16" → "16 de diciembre de 2026" en el idioma activo. */
export function dayLabel(day: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(`${day}T00:00:00Z`),
  );
}

/** "1 US$ = 0,950299 €": cuánto vale una unidad de una moneda en la de la colección. */
export function rateLabel(from: string, rate: string, to: string, locale: string): string {
  const one = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: from,
    maximumFractionDigits: 0,
  }).format(1);
  const value = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: to,
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  }).format(Number(rate));
  return `${one} = ${value}`;
}

type Totals = CollectionStats['spent'];
type Converted = NonNullable<CollectionStats['converted']>;

/** El total convertido de un recuadro, solo si mezcla monedas o no está en la de la colección. */
function convertedTotal(
  totals: Totals,
  total: Converted['spent'] | undefined,
  converted: Converted,
  locale: string,
): string | null {
  if (!total || total.items === 0) return null;
  if (totals.every((t) => t.currency === converted.currency)) return null;
  return formatMoney({ amountMinor: total.amountMinor, currency: converted.currency }, locale);
}

/** Convierte la respuesta de la API en lo que pinta la pantalla de estadísticas. */
export function statsView({ stats, collection, type, platforms, locale }: StatsContext): StatsView {
  const kinds = new Map(type.kinds.map((k) => [k.kind, k.labelKey]));
  const platformNames = new Map(platforms.map((p) => [p.id, p.name]));
  const customLabels = new Map(collection.customFields.map((f) => [f.key, f.label]));
  const amounts = (totals: CollectionStats['spent']) => totals.map((t) => formatMoney(t, locale));

  const converted = stats.converted;
  const totalOf = (totals: Totals, total: Converted['spent'] | undefined) =>
    converted ? convertedTotal(totals, total, converted, locale) : null;
  const convertedFields = new Map(converted?.customMoney.map((c) => [c.key, c.total]));
  const missing = new Set<string>();

  const money: MoneyTile[] = [];
  if (stats.spent.length > 0) {
    const total = totalOf(stats.spent, converted?.spent);
    if (total) converted?.spent.missingCurrencies.forEach((c) => missing.add(c));
    money.push({ ...key('stats.spent'), amounts: amounts(stats.spent), total });
  }
  for (const custom of stats.customMoney) {
    const label = customLabels.get(custom.key);
    if (label && custom.totals.length > 0) {
      const field = convertedFields.get(custom.key);
      const total = totalOf(custom.totals, field);
      if (total) field?.missingCurrencies.forEach((c) => missing.add(c));
      money.push({ ...text(label), amounts: amounts(custom.totals), total });
    }
  }
  const conversion: ConversionNote | null =
    converted && money.some((tile) => tile.total !== null)
      ? {
          noteKey: CONVERSION_NOTES[converted.source] ?? 'stats.conversion.other',
          date: dayLabel(converted.ratesDate, locale),
          rates: converted.rates.map((r) =>
            rateLabel(r.currency, r.rate, converted.currency, locale),
          ),
          missing: [...missing].sort(),
        }
      : null;

  const breakdowns: StatBreakdown[] = [
    {
      id: 'status',
      titleKey: 'stats.byStatus',
      bars: toBars(stats.byStatus, (k) => key(`items.status.${k ?? ''}`)),
    },
    {
      id: 'kind',
      titleKey: 'stats.byKind',
      bars: toBars(stats.byKind, (k) => {
        const labelKey = k ? kinds.get(k) : undefined;
        return labelKey ? key(labelKey) : key('stats.unknown');
      }),
    },
    {
      id: 'platform',
      titleKey: 'stats.byPlatform',
      bars: toBars(stats.byPlatform, (k) => {
        if (k === null) return key('stats.noPlatform');
        const name = platformNames.get(k);
        return name ? text(name) : key('stats.unknown');
      }),
    },
    {
      id: 'grade',
      titleKey: 'stats.byGrade',
      bars: toBars(stats.byGrade, (k) =>
        k === null ? key('stats.noCondition') : key(`items.grades.${k}`),
      ),
    },
  ];

  const maxMonth = Math.max(0, ...stats.addedByMonth.map((m) => m.count));
  const months = stats.addedByMonth.map((m) => ({
    month: m.month,
    label: monthLabel(m.month, locale),
    count: m.count,
    percent: percentOf(m.count, maxMonth),
  }));

  return {
    itemCount: stats.itemCount,
    unitCount: stats.unitCount,
    money,
    conversion,
    breakdowns: breakdowns.filter((b) => b.bars.length > 0),
    months,
  };
}
