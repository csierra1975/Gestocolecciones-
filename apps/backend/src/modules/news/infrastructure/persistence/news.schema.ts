import { index, integer, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

/** Fuentes de noticias dadas de alta por un administrador (ADR 047). */
export const newsSources = pgTable(
  'news_sources',
  {
    id: uuid('id').primaryKey(),
    name: text('name').notNull(),
    url: text('url').notNull(),
    lastFetchedAt: timestamp('last_fetched_at', { withTimezone: true }),
    lastError: text('last_error'),
    consecutiveFailures: integer('consecutive_failures').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [unique('news_sources_url_unique').on(table.url)],
);

/** Noticias leídas de los feeds: título, resumen en texto plano y enlace al original. */
export const newsItems = pgTable(
  'news_items',
  {
    id: uuid('id').primaryKey(),
    sourceId: uuid('source_id')
      .notNull()
      .references(() => newsSources.id, { onDelete: 'cascade' }),
    guid: text('guid').notNull(),
    title: text('title').notNull(),
    summary: text('summary'),
    url: text('url').notNull(),
    author: text('author'),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    unique('news_items_source_guid_unique').on(table.sourceId, table.guid),
    index('news_items_published_idx').on(table.publishedAt, table.id),
    index('news_items_source_published_idx').on(table.sourceId, table.publishedAt, table.id),
  ],
);

export type NewsSourceRow = typeof newsSources.$inferSelect;
export type NewsItemRow = typeof newsItems.$inferSelect;
