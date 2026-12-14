import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Colecciones de cada usuario. `version` es el contador del bloqueo optimista.
 * La clave foránea a `users` (ON DELETE CASCADE) se declara en la migración: el esquema no
 * importa tablas de otro módulo.
 */
export const collections = pgTable(
  'collections',
  {
    id: uuid('id').primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    typeId: text('type_id').notNull(),
    typeVersion: integer('type_version').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    currency: text('currency').notNull().default('EUR'),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('collections_owner_archived_idx').on(table.ownerId, table.archivedAt),
    check('collections_currency_check', sql`${table.currency} ~ '^[A-Z]{3}$'`),
    check('collections_name_length_check', sql`char_length(${table.name}) between 1 and 100`),
  ],
);

export type CollectionRow = typeof collections.$inferSelect;
