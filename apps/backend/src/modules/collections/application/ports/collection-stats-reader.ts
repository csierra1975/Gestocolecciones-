import type { CollectionAggregates } from '../../domain/collection-stats.js';

export interface StatsQuery {
  readonly collectionId: string;
  readonly ownerId: string;
  /** Claves de los campos propios de tipo importe (validadas contra la colección). */
  readonly moneyFieldKeys: readonly string[];
  /** Desde cuándo se cuentan las altas por mes. */
  readonly addedSince: Date;
}

/** Agregados de los ítems de una colección (lado de lectura). */
export interface CollectionStatsReader {
  aggregates(query: StatsQuery): Promise<CollectionAggregates>;
}

export const COLLECTION_STATS_READER = Symbol('CollectionStatsReader');
