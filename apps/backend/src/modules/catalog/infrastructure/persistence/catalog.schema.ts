import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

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

/** Fichas compartidas de obras (ADR 005). Se rellenan desde proveedores en la fase 3. */
export const catalogEntries = pgTable(
  'catalog_entries',
  {
    id: uuid('id').primaryKey(),
    typeId: text('type_id').notNull(),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    normalizedTitle: text('normalized_title').notNull(),
    data: jsonb('data').notNull().default({}),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }),
    providerPrimary: text('provider_primary'),
  },
  (table) => [
    index('catalog_entries_normalized_title_trgm_idx').using(
      'gin',
      sql`${table.normalizedTitle} gin_trgm_ops`,
    ),
    // Refresco en segundo plano: las fichas más antiguas primero (las nunca consultadas antes).
    index('catalog_entries_fetched_at_idx').on(table.fetchedAt.asc().nullsFirst()),
  ],
);

/** Ids de cada ficha en los proveedores externos. */
export const externalReferences = pgTable(
  'external_references',
  {
    catalogEntryId: uuid('catalog_entry_id')
      .notNull()
      .references(() => catalogEntries.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    externalId: text('external_id').notNull(),
    url: text('url'),
  },
  (table) => [
    primaryKey({ name: 'external_references_pk', columns: [table.catalogEntryId, table.provider] }),
    unique('external_references_provider_external_unique').on(table.provider, table.externalId),
  ],
);

/**
 * Identificadores de cada ficha que no son de un proveedor (ISBN), para encontrarla por ellos
 * (ADR 084 y 086). Sin unicidad por valor: dos ediciones pueden compartir un ISBN.
 */
export const catalogIdentifiers = pgTable(
  'catalog_identifiers',
  {
    catalogEntryId: uuid('catalog_entry_id')
      .notNull()
      .references(() => catalogEntries.id, { onDelete: 'cascade' }),
    scheme: text('scheme').notNull(),
    value: text('value').notNull(),
  },
  (table) => [
    primaryKey({ name: 'catalog_identifiers_pk', columns: [table.catalogEntryId, table.scheme] }),
    index('catalog_identifiers_scheme_value_idx').on(table.scheme, table.value),
  ],
);
