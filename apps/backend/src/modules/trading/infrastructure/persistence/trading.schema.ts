import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/**
 * Intercambios de ítems entre dos personas (ADR 044). Las claves foráneas de `proposer_id` y
 * `receiver_id` a `users` (ON DELETE CASCADE) se declaran solo en la migración. Los ítems y las
 * colecciones se guardan por id y sin clave foránea: el historial sobrevive a que se borren, y
 * por eso el intercambio guarda también los títulos.
 */
export const trades = pgTable(
  'trades',
  {
    id: uuid('id').primaryKey(),
    proposerId: uuid('proposer_id').notNull(),
    receiverId: uuid('receiver_id').notNull(),
    offeredItemId: uuid('offered_item_id').notNull(),
    requestedItemId: uuid('requested_item_id').notNull(),
    offeredTitle: text('offered_title').notNull(),
    requestedTitle: text('requested_title').notNull(),
    proposerCollectionId: uuid('proposer_collection_id').notNull(),
    receiverCollectionId: uuid('receiver_collection_id'),
    message: text('message'),
    status: text('status').notNull(),
    proposerConfirmed: boolean('proposer_confirmed').notNull().default(false),
    receiverConfirmed: boolean('receiver_confirmed').notNull().default(false),
    version: integer('version').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    check(
      'trades_status_check',
      sql`${table.status} in ('proposed', 'accepted', 'rejected', 'cancelled', 'completed')`,
    ),
    check('trades_distinct_people_check', sql`${table.proposerId} <> ${table.receiverId}`),
    // Un solo intercambio sin cerrar entre los mismos dos ítems.
    uniqueIndex('trades_open_pair_unique')
      .on(table.offeredItemId, table.requestedItemId)
      .where(sql`${table.status} in ('proposed', 'accepted')`),
    index('trades_proposer_idx').on(table.proposerId, table.updatedAt, table.id),
    index('trades_receiver_idx').on(table.receiverId, table.updatedAt, table.id),
  ],
);

export type TradeRow = typeof trades.$inferSelect;
