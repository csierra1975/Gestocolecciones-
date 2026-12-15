import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Proyección del portal y el feed (ADR 037). Las claves foráneas a `users` y `collections`
 * (ON DELETE CASCADE) se declaran solo en la migración: el esquema no importa tablas de
 * otros módulos.
 */
export const activityEntries = pgTable(
  'activity_entries',
  {
    id: uuid('id').primaryKey(),
    type: text('type').notNull(),
    actorId: uuid('actor_id').notNull(),
    collectionId: uuid('collection_id').notNull(),
    itemIds: uuid('item_ids').array().notNull(),
    itemCount: integer('item_count').notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    check(
      'activity_entries_type_check',
      sql`${table.type} in ('item_added', 'collection_published')`,
    ),
    index('activity_entries_recent_idx').on(table.occurredAt, table.id),
    index('activity_entries_actor_idx').on(table.actorId, table.occurredAt),
  ],
);

export type ActivityEntryRow = typeof activityEntries.$inferSelect;
