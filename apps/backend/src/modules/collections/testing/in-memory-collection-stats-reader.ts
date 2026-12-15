import type {
  CollectionStatsReader,
  StatsQuery,
} from '../application/ports/collection-stats-reader.js';
import {
  monthOf,
  sortCounts,
  sortTotals,
  type CollectionAggregates,
  type CountBy,
  type MoneyTotal,
} from '../domain/collection-stats.js';
import type { ItemProps } from '../domain/item.js';

/** Lado de lectura de estadísticas en memoria, con la misma semántica que el de PostgreSQL. */
export class InMemoryCollectionStatsReader implements CollectionStatsReader {
  constructor(private readonly items: () => readonly ItemProps[]) {}

  aggregates(query: StatsQuery): Promise<CollectionAggregates> {
    const items = this.items().filter(
      (i) => i.collectionId === query.collectionId && i.ownerId === query.ownerId,
    );
    const countBy = (keyOf: (i: ItemProps) => string | null): CountBy[] => {
      const counts = new Map<string | null, number>();
      for (const item of items) counts.set(keyOf(item), (counts.get(keyOf(item)) ?? 0) + 1);
      return sortCounts([...counts].map(([key, count]) => ({ key, count })));
    };
    const totals = (moneyOf: (i: ItemProps) => unknown): MoneyTotal[] => {
      const byCurrency = new Map<string, MoneyTotal>();
      for (const item of items) {
        const money = moneyOf(item);
        if (!isMoney(money)) continue;
        const current = byCurrency.get(money.currency);
        byCurrency.set(money.currency, {
          currency: money.currency,
          amountMinor: (current?.amountMinor ?? 0) + money.amountMinor,
          items: (current?.items ?? 0) + 1,
        });
      }
      return sortTotals(byCurrency.values());
    };
    const recent = items.filter((i) => i.createdAt >= query.addedSince);
    const months = new Map<string, number>();
    for (const item of recent) {
      const month = monthOf(item.createdAt);
      months.set(month, (months.get(month) ?? 0) + 1);
    }
    return Promise.resolve({
      itemCount: items.length,
      unitCount: items.reduce((sum, i) => sum + i.quantity, 0),
      byStatus: countBy((i) => i.status),
      byKind: countBy((i) => i.kind),
      byPlatform: countBy((i) => i.platformId),
      byGrade: countBy((i) => i.condition?.grade ?? null),
      spent: totals((i) => i.purchasePrice),
      customMoney: Object.fromEntries(
        query.moneyFieldKeys.map((key) => [key, totals((i) => i.customValues[key])]),
      ),
      addedByMonth: [...months].map(([key, count]) => ({ key, count })),
    });
  }
}

function isMoney(value: unknown): value is { amountMinor: number; currency: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { amountMinor?: unknown }).amountMinor === 'number' &&
    typeof (value as { currency?: unknown }).currency === 'string'
  );
}
