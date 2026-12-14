import { and, count, eq, gte, isNotNull, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type {
  CollectionStatsReader,
  StatsQuery,
} from '../../application/ports/collection-stats-reader.js';
import {
  sortCounts,
  sortTotals,
  type CollectionAggregates,
  type CountBy,
  type MoneyTotal,
} from '../../domain/collection-stats.js';
import { items } from './collections.schema.js';

/**
 * Estadísticas con agregados de PostgreSQL (sin traer los ítems a memoria). Las claves de
 * los campos propios van como parámetros, nunca concatenadas en el SQL.
 */
export class DrizzleCollectionStatsReader implements CollectionStatsReader {
  constructor(private readonly db: Database) {}

  async aggregates(query: StatsQuery): Promise<CollectionAggregates> {
    const scope = and(eq(items.collectionId, query.collectionId), eq(items.ownerId, query.ownerId));
    const month = sql<string>`to_char(${items.createdAt} at time zone 'UTC', 'YYYY-MM')`;
    const [totals, byStatus, byKind, byPlatform, byGrade, spent, addedByMonth] = await Promise.all([
      this.db
        .select({
          itemCount: count(),
          unitCount: sql<string>`coalesce(sum(${items.quantity}), 0)`,
        })
        .from(items)
        .where(scope),
      this.countBy(items.status, scope),
      this.countBy(items.kind, scope),
      this.countBy(items.platformId, scope),
      this.countBy(items.condition, scope),
      this.moneyTotals(
        items.purchaseCurrency,
        items.purchasePriceMinor,
        and(scope, isNotNull(items.purchasePriceMinor)),
      ),
      this.db
        .select({ key: month, count: count() })
        .from(items)
        .where(and(scope, gte(items.createdAt, query.addedSince)))
        .groupBy(month),
    ]);
    const customMoney: Record<string, MoneyTotal[]> = {};
    for (const key of query.moneyFieldKeys) {
      const value = sql`${items.customValues} -> ${key}`;
      customMoney[key] = await this.moneyTotals(
        sql<string>`${value} ->> 'currency'`,
        sql<string>`(${value} ->> 'amountMinor')::bigint`,
        and(scope, sql`jsonb_typeof(${value}) = 'object'`),
      );
    }
    return {
      itemCount: totals[0]?.itemCount ?? 0,
      unitCount: Number(totals[0]?.unitCount ?? 0),
      byStatus,
      byKind,
      byPlatform,
      byGrade,
      spent,
      customMoney,
      addedByMonth: addedByMonth.map((row) => ({ key: row.key, count: row.count })),
    };
  }

  private async countBy(column: AnyPgColumn, scope: SQL | undefined): Promise<CountBy[]> {
    const rows = await this.db
      .select({ key: sql<string | null>`${column}`, count: count() })
      .from(items)
      .where(scope)
      .groupBy(column);
    return sortCounts(rows);
  }

  private async moneyTotals(
    currency: AnyPgColumn | SQL,
    amount: AnyPgColumn | SQL,
    where: SQL | undefined,
  ): Promise<MoneyTotal[]> {
    const currencyExpr = sql<string>`${currency}`;
    const rows = await this.db
      .select({
        currency: currencyExpr,
        amountMinor: sql<string>`sum(${amount})`,
        items: count(),
      })
      .from(items)
      .where(where)
      // Por posición: la expresión lleva un parámetro y se repetiría con otro número.
      .groupBy(sql`1`);
    return sortTotals(
      rows.map((row) => ({
        currency: row.currency,
        amountMinor: Number(row.amountMinor),
        items: row.items,
      })),
    );
  }
}
