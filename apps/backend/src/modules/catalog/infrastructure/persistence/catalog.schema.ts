import { sql } from 'drizzle-orm';
import { check, integer, pgTable, primaryKey, text, unique, uuid } from 'drizzle-orm/pg-core';

/** Catálogo compartido de plataformas, con id interno estable y slug único. */
export const platforms = pgTable(
  'platforms',
  {
    id: uuid('id').primaryKey(),
    slug: text('slug').notNull().unique('platforms_slug_unique'),
    name: text('name').notNull(),
    manufacturer: text('manufacturer').notNull(),
    generation: integer('generation'),
    platformType: text('platform_type').notNull(),
  },
  (table) => [
    check(
      'platforms_type_check',
      sql`${table.platformType} in ('console', 'handheld', 'hybrid', 'pc', 'other')`,
    ),
  ],
);

export type PlatformRow = typeof platforms.$inferSelect;

/** Ids de cada plataforma en los proveedores externos (IGDB, RAWG...). */
export const platformExternalRefs = pgTable(
  'platform_external_refs',
  {
    platformId: uuid('platform_id')
      .notNull()
      .references(() => platforms.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    externalId: text('external_id').notNull(),
  },
  (table) => [
    primaryKey({ name: 'platform_external_refs_pk', columns: [table.platformId, table.provider] }),
    unique('platform_external_refs_provider_external_unique').on(table.provider, table.externalId),
  ],
);
