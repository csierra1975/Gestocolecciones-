import { index, pgTable, primaryKey, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { check } from 'drizzle-orm/pg-core';

/**
 * Comentarios y me gusta (ADR 039). El destino es polimórfico (colección o ítem), así que no
 * hay clave foránea al destino; la que une `author_id` / `user_id` con `users` (ON DELETE
 * CASCADE) se declara solo en la migración: el esquema no importa tablas de otros módulos.
 */
export const comments = pgTable(
  'comments',
  {
    id: uuid('id').primaryKey(),
    targetKind: text('target_kind').notNull(),
    targetId: uuid('target_id').notNull(),
    authorId: uuid('author_id').notNull(),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    check('comments_target_kind_check', sql`${table.targetKind} in ('collections', 'items')`),
    index('comments_target_idx').on(table.targetKind, table.targetId, table.createdAt, table.id),
  ],
);

export const likes = pgTable(
  'likes',
  {
    userId: uuid('user_id').notNull(),
    targetKind: text('target_kind').notNull(),
    targetId: uuid('target_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.targetKind, table.targetId] }),
    check('likes_target_kind_check', sql`${table.targetKind} in ('collections', 'items')`),
    index('likes_target_idx').on(table.targetKind, table.targetId),
  ],
);

/** Un voto de 1 a 5 por persona, destino y dimensión (ADR 040). */
export const ratings = pgTable(
  'ratings',
  {
    userId: uuid('user_id').notNull(),
    targetKind: text('target_kind').notNull(),
    targetId: uuid('target_id').notNull(),
    dimension: text('dimension').notNull(),
    value: smallint('value').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.targetKind, table.targetId, table.dimension] }),
    check('ratings_target_kind_check', sql`${table.targetKind} in ('collections', 'items')`),
    check('ratings_value_check', sql`${table.value} between 1 and 5`),
    index('ratings_target_idx').on(table.targetKind, table.targetId, table.dimension),
  ],
);

export type CommentRow = typeof comments.$inferSelect;
