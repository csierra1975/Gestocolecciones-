import { sql } from 'drizzle-orm';
import { date, index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

/**
 * Préstamos de ítems (ADR 050). Las claves foráneas de `owner_id` a `users` y de `item_id` a
 * `items` (ambas ON DELETE CASCADE) se declaran solo en la migración: el esquema no importa
 * tablas de otros módulos.
 */
export const loans = pgTable(
  'loans',
  {
    id: uuid('id').primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    itemId: uuid('item_id').notNull(),
    itemTitle: text('item_title').notNull(),
    borrower: text('borrower').notNull(),
    note: text('note'),
    lentAt: timestamp('lent_at', { withTimezone: true }).notNull(),
    dueDate: date('due_date', { mode: 'string' }),
    returnedAt: timestamp('returned_at', { withTimezone: true }),
    remindedAt: timestamp('reminded_at', { withTimezone: true }),
  },
  (table) => [
    // Un ítem solo puede estar prestado una vez a la vez.
    uniqueIndex('loans_one_active_per_item_idx')
      .on(table.itemId)
      .where(sql`${table.returnedAt} is null`),
    index('loans_owner_idx').on(table.ownerId, table.lentAt, table.id),
    index('loans_due_idx')
      .on(table.dueDate)
      .where(sql`${table.returnedAt} is null and ${table.remindedAt} is null`),
  ],
);

export type LoanRow = typeof loans.$inferSelect;
