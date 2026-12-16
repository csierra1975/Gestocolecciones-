import { sql } from 'drizzle-orm';
import {
  check,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/**
 * Denuncias, bloqueos y diario de auditoría (ADR 043). Las claves foráneas a `users` se declaran
 * solo en la migración: el esquema no importa tablas de otros módulos.
 */
export const reports = pgTable(
  'reports',
  {
    id: uuid('id').primaryKey(),
    reporterId: uuid('reporter_id').notNull(),
    kind: text('kind').notNull(),
    /** Id del comentario, colección o ítem, o alias de la persona. */
    target: text('target').notNull(),
    ownerId: uuid('owner_id').notNull(),
    reason: text('reason').notNull(),
    details: text('details'),
    label: text('label').notNull(),
    context: jsonb('context')
      .$type<{
        collectionId: string | null;
        itemId: string | null;
        handle: string | null;
      }>()
      .notNull(),
    status: text('status').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolvedBy: uuid('resolved_by'),
    resolutionNote: text('resolution_note'),
  },
  (table) => [
    check('reports_kind_check', sql`${table.kind} in ('comment', 'collection', 'item', 'user')`),
    check(
      'reports_reason_check',
      sql`${table.reason} in ('spam', 'harassment', 'inappropriate', 'illegal', 'other')`,
    ),
    check('reports_status_check', sql`${table.status} in ('open', 'dismissed', 'actioned')`),
    // Una persona solo puede tener una denuncia abierta sobre lo mismo.
    uniqueIndex('reports_open_unique')
      .on(table.reporterId, table.kind, table.target)
      .where(sql`${table.status} = 'open'`),
    index('reports_status_idx').on(table.status, table.createdAt, table.id),
    // Denuncias confirmadas contra una persona, para su reputación (ADR 058).
    index('reports_owner_actioned_idx')
      .on(table.ownerId)
      .where(sql`${table.status} = 'actioned'`),
  ],
);

export const blocks = pgTable(
  'blocks',
  {
    blockerId: uuid('blocker_id').notNull(),
    blockedId: uuid('blocked_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.blockerId, table.blockedId] }),
    check('blocks_not_self_check', sql`${table.blockerId} <> ${table.blockedId}`),
    index('blocks_blocked_idx').on(table.blockedId),
    index('blocks_blocker_idx').on(table.blockerId, table.createdAt, table.blockedId),
  ],
);

export const moderationAudit = pgTable(
  'moderation_audit',
  {
    id: uuid('id').primaryKey(),
    actorId: uuid('actor_id'),
    action: text('action').notNull(),
    reportId: uuid('report_id').references(() => reports.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('moderation_audit_created_idx').on(table.createdAt, table.id)],
);

export type ReportRow = typeof reports.$inferSelect;
export type AuditRow = typeof moderationAudit.$inferSelect;
