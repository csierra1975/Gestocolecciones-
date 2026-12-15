import * as z from 'zod';
import { profileSummarySchema } from './profiles.js';

/** Qué se puede denunciar: comentarios, colecciones e ítems públicos y personas (por alias). */
export const REPORT_KINDS = ['comment', 'collection', 'item', 'user'] as const;
export const reportKindSchema = z.enum(REPORT_KINDS);
export type ReportKind = z.infer<typeof reportKindSchema>;

export const REPORT_REASONS = ['spam', 'harassment', 'inappropriate', 'illegal', 'other'] as const;
export const reportReasonSchema = z.enum(REPORT_REASONS);
export type ReportReason = z.infer<typeof reportReasonSchema>;

export const REPORT_DETAILS_MAX_LENGTH = 500;

/** POST /reports. `target` es el id del comentario, colección o ítem, o el alias de la persona. */
export const createReportRequestSchema = z.strictObject({
  kind: reportKindSchema,
  target: z.string().min(1).max(64),
  reason: reportReasonSchema,
  details: z
    .string()
    .max(REPORT_DETAILS_MAX_LENGTH * 2)
    .nullable()
    .optional(),
});
export type CreateReportRequest = z.infer<typeof createReportRequestSchema>;

export const reportCreatedSchema = z.object({ id: z.uuid() });
export type ReportCreated = z.infer<typeof reportCreatedSchema>;

export const reportStatusSchema = z.enum(['open', 'dismissed', 'actioned']);
export type ReportStatus = z.infer<typeof reportStatusSchema>;

/** Una denuncia tal como la ve quien modera. */
export const reportSchema = z.object({
  id: z.uuid(),
  kind: reportKindSchema,
  reason: reportReasonSchema,
  details: z.string().nullable(),
  status: reportStatusSchema,
  /** Lo denunciado tal como estaba al denunciarlo (el texto del comentario, el nombre...). */
  label: z.string(),
  /** Dónde verlo: ids de colección e ítem o alias, si el contenido sigue siendo público. */
  context: z.object({
    collectionId: z.uuid().nullable(),
    itemId: z.uuid().nullable(),
    handle: z.string().nullable(),
  }),
  reporter: profileSummarySchema.nullable(),
  /** Quien es responsable de lo denunciado. */
  owner: profileSummarySchema.nullable(),
  createdAt: z.iso.datetime(),
  resolution: z
    .object({
      at: z.iso.datetime(),
      by: profileSummarySchema.nullable(),
      note: z.string().nullable(),
    })
    .nullable(),
});
export type Report = z.infer<typeof reportSchema>;

export const listReportsQuerySchema = z.strictObject({
  status: reportStatusSchema.default('open'),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(500).optional(),
});
export type ListReportsQuery = z.input<typeof listReportsQuerySchema>;

/** Del más antiguo al más reciente: lo que lleva más tiempo esperando va primero. */
export const reportPageSchema = z.object({
  items: z.array(reportSchema),
  nextCursor: z.string().nullable(),
});
export type ReportPage = z.infer<typeof reportPageSchema>;

/** `dismissed`: no hay infracción. `actioned`: la hay (un comentario se retira al momento). */
export const resolveReportRequestSchema = z.strictObject({
  resolution: z.enum(['dismissed', 'actioned']),
  note: z
    .string()
    .max(REPORT_DETAILS_MAX_LENGTH * 2)
    .nullable()
    .optional(),
});
export type ResolveReportRequest = z.infer<typeof resolveReportRequestSchema>;

/** GET /profiles/{handle}/block. */
export const blockStatusSchema = z.object({ blocked: z.boolean() });
export type BlockStatus = z.infer<typeof blockStatusSchema>;

export const AUDIT_ACTIONS = [
  'list_reports',
  'view_report',
  'resolve_report',
  'view_audit',
] as const;
export const auditActionSchema = z.enum(AUDIT_ACTIONS);

export const auditEntrySchema = z.object({
  id: z.uuid(),
  action: auditActionSchema,
  actor: profileSummarySchema.nullable(),
  reportId: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
});
export type AuditEntry = z.infer<typeof auditEntrySchema>;

export const listAuditQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().max(500).optional(),
});
export type ListAuditQuery = z.input<typeof listAuditQuerySchema>;

/** Del más reciente al más antiguo. */
export const auditPageSchema = z.object({
  items: z.array(auditEntrySchema),
  nextCursor: z.string().nullable(),
});
export type AuditPage = z.infer<typeof auditPageSchema>;
