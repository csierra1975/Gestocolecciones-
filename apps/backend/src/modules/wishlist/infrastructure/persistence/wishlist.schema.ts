import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Lista de deseos (ADR 049). Las claves foráneas de `owner_id` a `users` (ON DELETE CASCADE) y de
 * `catalog_entry_id` a `catalog_entries` (ON DELETE CASCADE) se declaran solo en la migración: el
 * esquema no importa tablas de otros módulos.
 */
export const wishes = pgTable(
  'wishes',
  {
    id: uuid('id').primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    title: text('title').notNull(),
    catalogEntryId: uuid('catalog_entry_id'),
    note: text('note'),
    maxPriceMinor: integer('max_price_minor'),
    maxPriceCurrency: text('max_price_currency'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    check(
      'wishes_max_price_check',
      sql`(${table.maxPriceMinor} is null) = (${table.maxPriceCurrency} is null) and (${table.maxPriceMinor} is null or ${table.maxPriceMinor} >= 0)`,
    ),
    index('wishes_owner_idx').on(table.ownerId, table.createdAt, table.id),
    index('wishes_catalog_entry_idx').on(table.catalogEntryId),
  ],
);

export type WishRow = typeof wishes.$inferSelect;
