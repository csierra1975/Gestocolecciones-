import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { ok, type Result } from '../../../shared-kernel/domain/result.js';
import { estimateMarket, WEEK_MS, weekStart } from '../domain/market-estimate.js';
import {
  byWeek,
  estimateFor,
  valueHistory,
  type MarketSnapshot,
  type ValuePoint,
} from '../domain/value-history.js';
import type {
  MarketPriceProvider,
  MarketSnapshotRepository,
  ValuationItems,
} from './ports/valuation-ports.js';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Ventana de precios que entran en una estimación: los dos últimos años. */
export const SAMPLE_WINDOW_DAYS = 730;
/** Semanas de histórico que se enseñan. */
export const HISTORY_WEEKS = 52;

/**
 * Pasada periódica: junta los precios de todas las fuentes, estima y guarda la instantánea
 * de esta semana (si ya había una, la sustituye). Devuelve cuántas estimaciones guardó.
 */
export class TakeMarketSnapshots {
  constructor(
    private readonly providers: readonly MarketPriceProvider[],
    private readonly snapshots: MarketSnapshotRepository,
    private readonly clock: Clock,
  ) {}

  async execute(): Promise<number> {
    const now = this.clock.now();
    const since = new Date(now.getTime() - SAMPLE_WINDOW_DAYS * DAY_MS);
    const samples = (await Promise.all(this.providers.map((p) => p.samples(since)))).flat();
    const takenAt = weekStart(now);
    const estimates = estimateMarket(samples).map((e) => ({ ...e, takenAt }));
    await this.snapshots.replaceWeek(takenAt, estimates);
    return estimates.length;
  }
}

export interface ItemMarketValue {
  readonly catalogued: boolean;
  readonly currency: string;
  readonly estimate: (MarketSnapshot & { readonly scope: 'platform' | 'entry' }) | null;
  readonly history: readonly { readonly takenAt: Date; readonly valueMinor: number }[];
}

const historySince = (now: Date) => new Date(weekStart(now).getTime() - HISTORY_WEEKS * WEEK_MS);

/** Valor estimado de un ítem propio y su evolución, en la moneda de la colección. */
export class GetItemMarketValue {
  constructor(
    private readonly items: ValuationItems,
    private readonly snapshots: MarketSnapshotRepository,
    private readonly clock: Clock,
  ) {}

  async execute(query: {
    userId: string;
    collectionId: string;
    itemId: string;
  }): Promise<Result<ItemMarketValue, NotFoundError>> {
    const found = await this.items.item(query.userId, query.collectionId, query.itemId);
    if (!found.ok) return found;
    const { currency, item } = found.value;
    if (!item.catalogEntryId) {
      return ok({ catalogued: false, currency, estimate: null, history: [] });
    }
    const rows = await this.snapshots.history(
      [item.catalogEntryId],
      currency,
      historySince(this.clock.now()),
    );
    const history = byWeek(rows).flatMap(([takenAt, week]) => {
      const estimate = estimateFor(week, item);
      return estimate ? [{ takenAt, valueMinor: estimate.valueMinor, estimate }] : [];
    });
    const latest = history.at(-1)?.estimate ?? null;
    return ok({
      catalogued: true,
      currency,
      estimate: latest
        ? { ...latest, scope: latest.platformId === null ? 'entry' : 'platform' }
        : null,
      history: history.map(({ takenAt, valueMinor }) => ({ takenAt, valueMinor })),
    });
  }
}

export interface CollectionValueHistory {
  readonly currency: string;
  readonly heldItems: number;
  readonly cataloguedItems: number;
  readonly points: readonly ValuePoint[];
}

/** Evolución del valor estimado de una colección propia frente a lo pagado. */
export class GetCollectionValueHistory {
  constructor(
    private readonly items: ValuationItems,
    private readonly snapshots: MarketSnapshotRepository,
    private readonly clock: Clock,
  ) {}

  async execute(query: {
    userId: string;
    collectionId: string;
  }): Promise<Result<CollectionValueHistory, NotFoundError>> {
    const found = await this.items.collection(query.userId, query.collectionId);
    if (!found.ok) return found;
    const { currency, items } = found.value;
    const held = items.filter((i) => i.held);
    const entryIds = [
      ...new Set(held.flatMap((i) => (i.catalogEntryId ? [i.catalogEntryId] : []))),
    ];
    const rows =
      entryIds.length > 0
        ? await this.snapshots.history(entryIds, currency, historySince(this.clock.now()))
        : [];
    return ok({
      currency,
      heldItems: held.length,
      cataloguedItems: held.filter((i) => i.catalogEntryId).length,
      points: valueHistory(held, rows, currency),
    });
  }
}
