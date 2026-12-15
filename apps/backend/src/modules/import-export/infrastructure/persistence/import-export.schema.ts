import { sql } from 'drizzle-orm';
import {
  check,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import type {
  ImportCandidate,
  ImportSelection,
  RowIssue,
  RowValues,
} from '../../domain/import-row.js';

/**
 * Importaciones de CSV. La clave foránea a `collections` (ON DELETE CASCADE) se declara en la
 * migración: el esquema no importa tablas de otro módulo.
 */
export const importJobs = pgTable(
  'import_jobs',
  {
    id: uuid('id').primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    collectionId: uuid('collection_id').notNull(),
    status: text('status').notNull(),
    fileName: text('file_name'),
    ignoredColumns: jsonb('ignored_columns').$type<string[]>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [
    index('import_jobs_collection_idx').on(table.collectionId, table.createdAt),
    check(
      'import_jobs_status_check',
      sql`${table.status} in ('identifying', 'review', 'importing', 'completed', 'undone')`,
    ),
  ],
);

/** Filas de una importación: lo leído, la identificación, la decisión y el resultado. */
export const importRows = pgTable(
  'import_rows',
  {
    importId: uuid('import_id')
      .notNull()
      .references(() => importJobs.id, { onDelete: 'cascade' }),
    line: integer('line').notNull(),
    values: jsonb('values').$type<RowValues>().notNull(),
    match: text('match').notNull(),
    unmatchedReason: text('unmatched_reason'),
    candidates: jsonb('candidates').$type<ImportCandidate[]>().notNull(),
    selection: jsonb('selection').$type<ImportSelection>(),
    issues: jsonb('issues').$type<RowIssue[]>().notNull(),
    outcome: text('outcome'),
    itemId: uuid('item_id'),
  },
  (table) => [primaryKey({ columns: [table.importId, table.line] })],
);

/**
 * Índice propio de códigos de barras (compartido): qué ficha de qué proveedor corresponde a
 * un código. Se llena al importar filas con código y ficha elegida.
 */
export const barcodeMappings = pgTable('barcode_mappings', {
  barcode: text('barcode').primaryKey(),
  provider: text('provider').notNull(),
  externalId: text('external_id').notNull(),
  title: text('title').notNull(),
  platformId: uuid('platform_id'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
});

const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType: () => 'bytea',
  toDriver: (value) => Buffer.from(value),
  fromDriver: (value) => new Uint8Array(value),
});

/**
 * Exportaciones de una colección. La clave foránea a `collections` (ON DELETE CASCADE) se
 * declara en la migración.
 */
export const exportJobs = pgTable(
  'export_jobs',
  {
    id: uuid('id').primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    collectionId: uuid('collection_id').notNull(),
    format: text('format').notNull(),
    status: text('status').notNull(),
    fileName: text('file_name'),
    itemCount: integer('item_count'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
  },
  (table) => [
    index('export_jobs_collection_idx').on(table.collectionId, table.createdAt),
    index('export_jobs_expires_idx').on(table.expiresAt),
    check('export_jobs_format_check', sql`${table.format} in ('csv', 'json')`),
    check('export_jobs_status_check', sql`${table.status} in ('preparing', 'ready', 'failed')`),
  ],
);

/** Fichero de una exportación, aparte para no leerlo al consultar el estado. */
export const exportFiles = pgTable('export_files', {
  exportId: uuid('export_id')
    .primaryKey()
    .references(() => exportJobs.id, { onDelete: 'cascade' }),
  content: bytea('content').notNull(),
});

export type ImportJobRow = typeof importJobs.$inferSelect;
export type ExportJobRow = typeof exportJobs.$inferSelect;
export type ImportRowRecord = typeof importRows.$inferSelect;
