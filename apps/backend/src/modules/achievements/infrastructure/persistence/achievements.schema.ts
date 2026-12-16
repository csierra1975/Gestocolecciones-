import { boolean, index, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Logros conseguidos (ADR 059). La clave foránea de `user_id` a `users` (ON DELETE CASCADE) se
 * declara solo en la migración: el esquema no importa tablas de otros módulos. El código no
 * lleva CHECK: la lista crece con cada regla nueva y la valida la aplicación.
 */
export const achievements = pgTable(
  'achievements',
  {
    userId: uuid('user_id').notNull(),
    code: text('code').notNull(),
    earnedAt: timestamp('earned_at', { withTimezone: true }).notNull(),
    hidden: boolean('hidden').notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.code] }),
    index('achievements_user_idx').on(table.userId, table.earnedAt),
  ],
);

export type AchievementRow = typeof achievements.$inferSelect;
