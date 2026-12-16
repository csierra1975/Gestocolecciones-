import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Instantáneas semanales del valor de mercado estimado (ADR 062). Una fila por ficha,
 * plataforma (null: cualquiera) y moneda cada semana. Las claves foráneas a `catalog_entries`
 * y `platforms` se declaran solo en la migración: el esquema no importa tablas de otros módulos.
 */
export const marketPriceSnapshots = pgTable(
  'market_price_snapshots',
  {
    catalogEntryId: uuid('catalog_entry_id').notNull(),
    platformId: uuid('platform_id'),
    currency: text('currency').notNull(),
    valueMinor: integer('value_minor').notNull(),
    sampleSize: integer('sample_size').notNull(),
    communityCount: integer('community_count').notNull(),
    boardCount: integer('board_count').notNull(),
    takenAt: timestamp('taken_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    check(
      'market_price_snapshots_counts_check',
      sql`${table.valueMinor} >= 0 and ${table.sampleSize} = ${table.communityCount} + ${table.boardCount}`,
    ),
    index('market_price_snapshots_entry_idx').on(
      table.catalogEntryId,
      table.currency,
      table.takenAt,
    ),
    index('market_price_snapshots_week_idx').on(table.takenAt),
  ],
);
