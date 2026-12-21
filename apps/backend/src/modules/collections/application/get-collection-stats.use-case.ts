import type { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import {
  fillMonths,
  startOfMonthsAgo,
  sumConverted,
  type ConvertedTotal,
  type CountBy,
  type MonthCount,
  type MoneyTotal,
} from '../domain/collection-stats.js';
import { collectionNotFound } from './collection-errors.js';
import type { CollectionRepository } from './ports/collection-repository.js';
import type { CollectionStatsReader } from './ports/collection-stats-reader.js';
import type { CurrencyConverter } from './ports/currency-converter.js';

/** Meses de la serie de altas (el actual y los 11 anteriores). */
export const STATS_MONTHS = 12;

export interface CollectionStats {
  readonly itemCount: number;
  readonly unitCount: number;
  readonly byStatus: readonly CountBy[];
  readonly byKind: readonly CountBy[];
  readonly byPlatform: readonly CountBy[];
  readonly byGrade: readonly CountBy[];
  readonly spent: readonly MoneyTotal[];
  /** Un total por cada campo propio de tipo importe, en el orden de la colección. */
  readonly customMoney: readonly { readonly key: string; readonly totals: readonly MoneyTotal[] }[];
  readonly addedByMonth: readonly MonthCount[];
  /** Los importes pasados a la moneda de la colección, o null si no hay tipos (ADR 071). */
  readonly converted: ConvertedStats | null;
}

/** Totales en la moneda de la colección y los tipos con los que se convirtieron. */
export interface ConvertedStats {
  readonly currency: string;
  readonly ratesDate: string;
  readonly source: string;
  readonly rates: readonly { readonly currency: string; readonly rate: string }[];
  readonly spent: ConvertedTotal;
  readonly customMoney: readonly { readonly key: string; readonly total: ConvertedTotal }[];
}

/**
 * Resumen de una colección propia: recuentos por estado, clase, plataforma y conservación,
 * importes sumados por moneda (lo pagado y cada campo propio de importe), esos mismos importes
 * convertidos a la moneda de la colección y altas por mes.
 */
export class GetCollectionStats {
  constructor(
    private readonly collections: CollectionRepository,
    private readonly reader: CollectionStatsReader,
    private readonly converter: CurrencyConverter,
    private readonly clock: Clock,
  ) {}

  async execute(query: {
    userId: string;
    collectionId: string;
  }): Promise<Result<CollectionStats, NotFoundError>> {
    const collection = await this.collections.findOwned(query.collectionId, query.userId);
    if (!collection) return err(collectionNotFound());
    const now = this.clock.now();
    const moneyFieldKeys = collection.customFields
      .filter((f) => f.dataType === 'money')
      .map((f) => f.key);
    const aggregates = await this.reader.aggregates({
      collectionId: collection.id,
      ownerId: query.userId,
      moneyFieldKeys,
      addedSince: startOfMonthsAgo(now, STATS_MONTHS - 1),
    });
    const customMoney = moneyFieldKeys.map((key) => ({
      key,
      totals: aggregates.customMoney[key] ?? [],
    }));
    return ok({
      itemCount: aggregates.itemCount,
      unitCount: aggregates.unitCount,
      byStatus: aggregates.byStatus,
      byKind: aggregates.byKind,
      byPlatform: aggregates.byPlatform,
      byGrade: aggregates.byGrade,
      spent: aggregates.spent,
      customMoney,
      addedByMonth: fillMonths(aggregates.addedByMonth, now, STATS_MONTHS),
      converted: await this.convert(collection.currency, aggregates.spent, customMoney),
    });
  }

  /** Una sola conversión para todos los totales, así todos usan los tipos del mismo día. */
  private async convert(
    currency: string,
    spent: readonly MoneyTotal[],
    customMoney: readonly { key: string; totals: readonly MoneyTotal[] }[],
  ): Promise<ConvertedStats | null> {
    const groups = [spent, ...customMoney.map((field) => field.totals)];
    const conversion = await this.converter.convert(currency, groups.flat());
    if (!conversion) return null;
    let offset = 0;
    const [spentTotal, ...fieldTotals] = groups.map((totals) => {
      const converted = conversion.amountsMinor.slice(offset, offset + totals.length);
      offset += totals.length;
      return sumConverted(totals, converted);
    });
    return {
      currency,
      ratesDate: conversion.ratesDate,
      source: conversion.source,
      rates: conversion.rates,
      spent: spentTotal ?? sumConverted([], []),
      customMoney: customMoney.map((field, index) => ({
        key: field.key,
        total: fieldTotals[index] ?? sumConverted([], []),
      })),
    };
  }
}
