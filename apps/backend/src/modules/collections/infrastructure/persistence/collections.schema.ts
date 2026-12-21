import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { ConditionReport } from '../../domain/condition-report.js';
import type { CustomField } from '../../domain/custom-field.js';

/** Campo guardado: los anteriores a la visibilidad por campo no tienen `public`. */
export type StoredCustomField = Omit<CustomField, 'public'> & { readonly public?: boolean };

/**
 * Colecciones de cada usuario. `version` es el contador del bloqueo optimista.
 * La clave foránea a `users` (ON DELETE CASCADE) se declara en la migración: el esquema no
 * importa tablas de otro módulo.
 */
export const collections = pgTable(
  'collections',
  {
    id: uuid('id').primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    typeId: text('type_id').notNull(),
    typeVersion: integer('type_version').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    currency: text('currency').notNull().default('EUR'),
    // Definiciones de los campos personalizados (validadas en el dominio).
    customFields: jsonb('custom_fields').$type<StoredCustomField[]>().notNull().default([]),
    visibility: text('visibility').notNull().default('private'),
    // Enlace secreto (ADR 081). El valor por defecto solo lo usa la versión anterior de la API
    // mientras se actualiza: el dominio siempre lo da.
    shareId: uuid('share_id').notNull().defaultRandom(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('collections_owner_archived_idx').on(table.ownerId, table.archivedAt),
    check('collections_currency_check', sql`${table.currency} ~ '^[A-Z]{3}$'`),
    check('collections_name_length_check', sql`char_length(${table.name}) between 1 and 100`),
    check(
      'collections_visibility_check',
      sql`${table.visibility} in ('private', 'unlisted', 'public')`,
    ),
    uniqueIndex('collections_share_id_idx').on(table.shareId),
    index('collections_public_idx')
      .on(table.ownerId, table.publishedAt)
      .where(sql`${table.visibility} = 'public'`),
  ],
);

export type CollectionRow = typeof collections.$inferSelect;

/**
 * Ítems (copias) de cada colección. Campos base en columnas; los específicos de la clase en
 * `attributes` y los personalizados en `custom_values` (JSONB validados en la aplicación).
 * Las claves foráneas a `platforms` y `catalog_entries` (otro módulo) van en la migración.
 */
export const items = pgTable(
  'items',
  {
    id: uuid('id').primaryKey(),
    collectionId: uuid('collection_id')
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
    ownerId: uuid('owner_id').notNull(),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    status: text('status').notNull().default('owned'),
    quantity: integer('quantity').notNull().default(1),
    condition: text('condition'),
    conditionDetails: jsonb('condition_details').$type<ConditionReport>(),
    acquiredAt: date('acquired_at', { mode: 'string' }),
    tags: text('tags').array().notNull().default([]),
    catalogEntryId: uuid('catalog_entry_id'),
    platformId: uuid('platform_id'),
    source: text('source').notNull().default('manual'),
    attributes: jsonb('attributes').$type<Record<string, unknown>>().notNull().default({}),
    customValues: jsonb('custom_values').$type<Record<string, unknown>>().notNull().default({}),
    overrides: jsonb('overrides').$type<Record<string, unknown>>().notNull().default({}),
    purchasePriceMinor: bigint('purchase_price_minor', { mode: 'number' }),
    purchaseCurrency: text('purchase_currency'),
    purchasePlace: text('purchase_place'),
    hidden: boolean('hidden').notNull().default(false),
    /**
     * Acuerdo abierto que reserva el ítem (ADR 074). Sin clave foránea: `agreements` es otro
     * módulo; solo lo escriben las operaciones condicionadas de reserva.
     */
    lockedBy: uuid('locked_by'),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('items_collection_kind_idx').on(table.collectionId, table.kind),
    index('items_locked_by_idx')
      .on(table.lockedBy)
      .where(sql`${table.lockedBy} is not null`),
    index('items_owner_idx').on(table.ownerId),
    index('items_attributes_gin_idx').using('gin', sql`${table.attributes} jsonb_path_ops`),
    index('items_custom_values_gin_idx').using('gin', sql`${table.customValues} jsonb_path_ops`),
    // f_unaccent es un envoltorio IMMUTABLE de unaccent creado en la migración.
    index('items_title_trgm_idx').using('gin', sql`f_unaccent(lower(${table.title})) gin_trgm_ops`),
    check('items_quantity_check', sql`${table.quantity} >= 1`),
    check(
      'items_status_check',
      sql`${table.status} in ('owned', 'wishlist', 'sold', 'lent', 'ordered')`,
    ),
    check(
      'items_purchase_price_check',
      sql`(${table.purchasePriceMinor} is null) = (${table.purchaseCurrency} is null) and (${table.purchasePriceMinor} is null or ${table.purchasePriceMinor} >= 0)`,
    ),
  ],
);

export type ItemRow = typeof items.$inferSelect;
