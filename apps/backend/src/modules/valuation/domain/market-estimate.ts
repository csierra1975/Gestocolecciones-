/**
 * Estimación del valor de mercado (ADR 062): la mediana de lo que pagó la comunidad y de lo
 * que pedían los anuncios Vendo cerrados. Siempre por moneda (no se convierte) y solo con
 * datos suficientes; lo pagado por la comunidad cuenta solo con varias personas distintas.
 */

export const PRICE_SOURCES = ['community', 'board'] as const;
export type PriceSource = (typeof PRICE_SOURCES)[number];

/** Precio por unidad observado en una fuente. */
export interface PriceSample {
  readonly source: PriceSource;
  readonly catalogEntryId: string;
  /** Plataforma del ítem; el tablón no la sabe (null). */
  readonly platformId: string | null;
  readonly ownerId: string;
  readonly amountMinor: number;
  readonly currency: string;
}

/** Personas distintas que tienen que haber pagado algo para que lo pagado cuente. */
export const COMMUNITY_MIN_OWNERS = 5;
/** Datos mínimos para dar una estimación. */
export const MIN_SAMPLES = 3;

export type SourceCounts = Readonly<Record<PriceSource, number>>;

export interface MarketEstimate {
  readonly catalogEntryId: string;
  /** Plataforma concreta, o null para la ficha en cualquier plataforma. */
  readonly platformId: string | null;
  readonly currency: string;
  readonly valueMinor: number;
  readonly sampleSize: number;
  readonly sources: SourceCounts;
}

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? 0;
  return Math.round(((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2);
}

const distinctOwners = (samples: readonly PriceSample[]) =>
  new Set(samples.map((s) => s.ownerId)).size;

/** Lo pagado por la comunidad solo cuenta si viene de bastantes personas distintas. */
const communityOf = (samples: readonly PriceSample[]) => {
  const community = samples.filter((s) => s.source === 'community');
  return distinctOwners(community) >= COMMUNITY_MIN_OWNERS ? community : [];
};

function estimateOf(
  key: { catalogEntryId: string; platformId: string | null; currency: string },
  samples: readonly PriceSample[],
): MarketEstimate | null {
  if (samples.length < MIN_SAMPLES) return null;
  return {
    ...key,
    valueMinor: median(samples.map((s) => s.amountMinor)),
    sampleSize: samples.length,
    sources: {
      community: samples.filter((s) => s.source === 'community').length,
      board: samples.filter((s) => s.source === 'board').length,
    },
  };
}

/**
 * Estimaciones por ficha y moneda (en cualquier plataforma, con las dos fuentes) y por ficha,
 * plataforma y moneda (solo con lo pagado por la comunidad, porque el tablón no la sabe).
 */
export function estimateMarket(samples: readonly PriceSample[]): MarketEstimate[] {
  const groups = new Map<string, PriceSample[]>();
  for (const sample of samples) {
    const key = `${sample.catalogEntryId}|${sample.currency}`;
    const group = groups.get(key);
    if (group) group.push(sample);
    else groups.set(key, [sample]);
  }
  const estimates: MarketEstimate[] = [];
  for (const group of groups.values()) {
    const first = group[0];
    if (!first) continue;
    const { catalogEntryId, currency } = first;
    const board = group.filter((s) => s.source === 'board');
    const wide = estimateOf({ catalogEntryId, platformId: null, currency }, [
      ...communityOf(group),
      ...board,
    ]);
    if (wide) estimates.push(wide);
    const platforms = new Set(group.flatMap((s) => (s.platformId ? [s.platformId] : [])));
    for (const platformId of [...platforms].sort()) {
      const onPlatform = communityOf(group.filter((s) => s.platformId === platformId));
      const estimate = estimateOf({ catalogEntryId, platformId, currency }, onPlatform);
      if (estimate) estimates.push(estimate);
    }
  }
  return estimates;
}

const DAY_MS = 24 * 60 * 60 * 1000;
export const WEEK_MS = 7 * DAY_MS;

/** Lunes a las 00:00 UTC de la semana de `date`: la fecha de su instantánea semanal. */
export function weekStart(date: Date): Date {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const sinceMonday = (day.getUTCDay() + 6) % 7;
  return new Date(day.getTime() - sinceMonday * DAY_MS);
}
