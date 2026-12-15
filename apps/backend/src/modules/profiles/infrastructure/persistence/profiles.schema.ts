import { customType, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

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
