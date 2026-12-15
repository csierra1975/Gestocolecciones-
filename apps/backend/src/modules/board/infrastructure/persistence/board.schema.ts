import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Anuncios del tablón (ADR 046). Las claves foráneas de `owner_id` a `users` (ON DELETE CASCADE)
 * y de `catalog_entry_id` a `catalog_entries` (ON DELETE SET NULL) se declaran solo en la
 * migración: el esquema no importa tablas de otros módulos.
 */
export const ads = pgTable(
  'ads',
  {
    id: uuid('id').primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    type: text('type').notNull(),
    status: text('status').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    catalogEntryId: uuid('catalog_entry_id'),
    priceMinor: integer('price_minor'),
    currency: text('currency'),
    version: integer('version').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    check('ads_type_check', sql`${table.type} in ('sell', 'buy', 'swap')`),
    check('ads_status_check', sql`${table.status} in ('open', 'closed')`),
    check(
      'ads_price_check',
      sql`(${table.priceMinor} is null) = (${table.currency} is null) and (${table.priceMinor} is null or ${table.priceMinor} >= 0) and (${table.type} <> 'swap' or ${table.priceMinor} is null)`,
    ),
    index('ads_open_idx').on(table.status, table.createdAt, table.id),
    index('ads_owner_idx').on(table.ownerId, table.createdAt, table.id),
    index('ads_catalog_entry_idx').on(table.catalogEntryId),
  ],
);

export type AdRow = typeof ads.$inferSelect;
