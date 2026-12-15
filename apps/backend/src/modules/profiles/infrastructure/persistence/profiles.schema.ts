import { sql } from 'drizzle-orm';
import {
  check,
  customType,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

/** Texto insensible a mayúsculas (extensión citext de PostgreSQL). */
const citext = customType<{ data: string }>({ dataType: () => 'citext' });

/**
 * Perfiles públicos. La clave foránea a `users` (ON DELETE CASCADE) se declara en la
 * migración: el esquema no importa tablas de otro módulo.
 */
export const profiles = pgTable('profiles', {
  userId: uuid('user_id').primaryKey(),
  handle: citext('handle').notNull().unique('profiles_handle_unique'),
  displayName: text('display_name'),
  bio: text('bio'),
  country: text('country'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
});

export type ProfileRow = typeof profiles.$inferSelect;

/**
 * Quién sigue a quién. Las dos personas tienen perfil (claves foráneas a `profiles`, mismo
 * módulo): al borrar un perfil se borran sus seguimientos.
 */
export const follows = pgTable(
  'follows',
  {
    followerId: uuid('follower_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'cascade' }),
    followeeId: uuid('followee_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.followerId, table.followeeId] }),
    check('follows_not_self', sql`${table.followerId} <> ${table.followeeId}`),
    index('follows_followee_idx').on(table.followeeId, table.createdAt),
    index('follows_follower_idx').on(table.followerId, table.createdAt),
  ],
);

export type FollowRow = typeof follows.$inferSelect;
