import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import type { NotificationPayload } from '../../domain/notification.js';

/**
 * Outbox y avisos (ADR 041). La clave foránea de `notifications.recipient_id` a `users`
 * (ON DELETE CASCADE) se declara solo en la migración: el esquema no importa tablas de otros
 * módulos.
 */
export const outboxEvents = pgTable(
  'outbox_events',
  {
    id: uuid('id').primaryKey(),
    type: text('type').notNull(),
    payload: jsonb('payload').$type<unknown>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    attempts: integer('attempts').notNull().default(0),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    failedAt: timestamp('failed_at', { withTimezone: true }),
  },
  (table) => [
    // Solo los pendientes: es lo que recorre el procesador.
    index('outbox_events_pending_idx')
      .on(table.createdAt)
      .where(sql`${table.processedAt} is null and ${table.failedAt} is null`),
  ],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey(),
    recipientId: uuid('recipient_id').notNull(),
    type: text('type').notNull(),
    payload: jsonb('payload').$type<NotificationPayload>().notNull(),
    outboxEventId: uuid('outbox_event_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    readAt: timestamp('read_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'notifications_type_check',
      sql`${table.type} in ('new_follower', 'new_comment', 'wishlist_match', 'loan_overdue', 'achievement_unlocked')`,
    ),
    unique('notifications_event_recipient_unique').on(table.outboxEventId, table.recipientId),
    index('notifications_recipient_idx').on(table.recipientId, table.createdAt, table.id),
  ],
);

/**
 * Preferencias de correo (ADR 048). Sin fila, todo desactivado. La clave foránea de `user_id` a
 * `users` (ON DELETE CASCADE) se declara solo en la migración.
 */
export const notificationPreferences = pgTable('notification_preferences', {
  userId: uuid('user_id').primaryKey(),
  emailNewFollower: boolean('email_new_follower').notNull(),
  emailNewComment: boolean('email_new_comment').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
});

export type NotificationRow = typeof notifications.$inferSelect;
