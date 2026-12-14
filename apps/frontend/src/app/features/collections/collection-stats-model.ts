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

/** Convierte la respuesta de la API en lo que pinta la pantalla de estadísticas. */
export function statsView({ stats, collection, type, platforms, locale }: StatsContext): StatsView {
  const kinds = new Map(type.kinds.map((k) => [k.kind, k.labelKey]));
  const platformNames = new Map(platforms.map((p) => [p.id, p.name]));
  const customLabels = new Map(collection.customFields.map((f) => [f.key, f.label]));
  const amounts = (totals: CollectionStats['spent']) => totals.map((t) => formatMoney(t, locale));

  const money: MoneyTile[] = [];
  if (stats.spent.length > 0) money.push({ ...key('stats.spent'), amounts: amounts(stats.spent) });
  for (const custom of stats.customMoney) {
    const label = customLabels.get(custom.key);
    if (label && custom.totals.length > 0) {
      money.push({ ...text(label), amounts: amounts(custom.totals) });
    }
  }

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
    breakdowns: breakdowns.filter((b) => b.bars.length > 0),
    months,
  };
}
