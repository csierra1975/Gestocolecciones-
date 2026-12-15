import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

/**
 * Mensajes privados (ADR 042). Las claves foráneas de `user_a`, `user_b` y `sender_id` a `users`
 * (ON DELETE CASCADE) se declaran solo en la migración: el esquema no importa tablas de otros módulos.
 */
export const conversations = pgTable(
  'conversations',
  {
    id: uuid('id').primaryKey(),
    userA: uuid('user_a').notNull(),
    userB: uuid('user_b').notNull(),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }).notNull(),
    lastSenderId: uuid('last_sender_id').notNull(),
    lastPreview: text('last_preview').notNull(),
    readAtA: timestamp('read_at_a', { withTimezone: true }),
    readAtB: timestamp('read_at_b', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    unique('conversations_pair_unique').on(table.userA, table.userB),
    check('conversations_ordered_check', sql`${table.userA} < ${table.userB}`),
    index('conversations_a_idx').on(table.userA, table.lastMessageAt, table.id),
    index('conversations_b_idx').on(table.userB, table.lastMessageAt, table.id),
  ],
);

export const messages = pgTable(
  'messages',
  {
    id: uuid('id').primaryKey(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    senderId: uuid('sender_id').notNull(),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('messages_conversation_idx').on(table.conversationId, table.createdAt, table.id),
    index('messages_sender_idx').on(table.senderId, table.createdAt),
  ],
);

export type ConversationRow = typeof conversations.$inferSelect;
export type MessageRow = typeof messages.$inferSelect;
