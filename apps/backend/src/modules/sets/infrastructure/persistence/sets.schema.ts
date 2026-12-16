import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { SetEntryProps } from '../../domain/collection-set.js';

/**
 * Sets por completar (ADR 052). Las claves foráneas de `owner_id` a `users` y de `collection_id`
 * a `collections` (ambas ON DELETE CASCADE) se declaran solo en la migración: el esquema no
 * importa tablas de otros módulos. La lista de entradas va en una columna JSON: siempre se lee
 * y se sustituye entera.
 */
export const collectionSets = pgTable(
  'collection_sets',
  {
    id: uuid('id').primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    collectionId: uuid('collection_id').notNull(),
    name: text('name').notNull(),
    entries: jsonb('entries').$type<SetEntryProps[]>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('collection_sets_owner_idx').on(table.ownerId, table.createdAt, table.id)],
);

export type CollectionSetRow = typeof collectionSets.$inferSelect;
