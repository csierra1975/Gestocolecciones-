import * as z from 'zod';
import { moneySchema } from './items.js';
import { fieldIssueSchema } from './problem-details.js';

/**
 * Estado de un trabajo de importación: se identifica en segundo plano, la persona revisa,
 * se crean los ítems en segundo plano y queda completado (o deshecho).
 */
export const importStatusSchema = z.enum([
  'identifying',
  'review',
  'importing',
  'completed',
  'undone',
]);
export type ImportStatus = z.infer<typeof importStatusSchema>;

/**
 * Resultado de identificar una fila: coincidencia segura, varios candidatos, ninguno o
 * fila con errores (no se puede importar).
 */
export const importMatchSchema = z.enum([
  'pending',
  'matched',
  'ambiguous',
  'unmatched',
  'invalid',
]);
export type ImportMatch = z.infer<typeof importMatchSchema>;

/** Por qué una fila no tiene coincidencia. */
export const importUnmatchedReasonSchema = z.enum(['not_found', 'unavailable', 'not_searchable']);

/** Lo que se decide para una fila: un candidato, alta manual (sin ficha) o no importarla. */
export const importSelectionSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('candidate'),
    provider: z.string().min(1).max(20),
    externalId: z.string().min(1).max(100),
  }),
  z.strictObject({ kind: z.literal('manual') }),
  z.strictObject({ kind: z.literal('skip') }),
]);
export type ImportSelection = z.infer<typeof importSelectionSchema>;

export const importOutcomeSchema = z.enum(['imported', 'failed', 'skipped']);

export const importCandidateSchema = z.object({
  provider: z.string(),
  externalId: z.string(),
  title: z.string(),
  releaseYear: z.number().int().nullable(),
  platformIds: z.array(z.string()),
  coverUrl: z.string().nullable(),
  /** Parecido con la fila, de 0 a 1. */
  score: z.number(),
});
export type ImportCandidate = z.infer<typeof importCandidateSchema>;

export const importRowSchema = z.object({
  /** Línea del fichero (la cabecera es la 1). */
  line: z.number().int(),
  title: z.string().nullable(),
  barcode: z.string().nullable(),
  /** Texto de la plataforma tal como venía y la plataforma del catálogo que le corresponde. */
  platformText: z.string().nullable(),
  platformId: z.string().nullable(),
  kind: z.string(),
  /** Precio de compra tal como se ha leído, para revisarlo antes de importar. */
  purchasePrice: moneySchema.nullable(),
  match: importMatchSchema,
  unmatchedReason: importUnmatchedReasonSchema.nullable(),
  candidates: z.array(importCandidateSchema),
  selection: importSelectionSchema.nullable(),
  /** Problemas de la fila: al leerla o al crear el ítem. `path` es la columna o el campo. */
  issues: z.array(fieldIssueSchema),
  outcome: importOutcomeSchema.nullable(),
  itemId: z.string().nullable(),
});
export type ImportRow = z.infer<typeof importRowSchema>;

export const importJobSchema = z.object({
  id: z.uuid(),
  collectionId: z.uuid(),
  status: importStatusSchema,
  fileName: z.string().nullable(),
  totalRows: z.number().int(),
  identifiedRows: z.number().int(),
  processedRows: z.number().int(),
  importedRows: z.number().int(),
  failedRows: z.number().int(),
  /** Columnas del fichero que no se reconocieron (se ignoran). */
  ignoredColumns: z.array(z.string()),
  createdAt: z.iso.datetime(),
  completedAt: z.iso.datetime().nullable(),
  /** Hasta cuándo se puede deshacer, si está completada. */
  undoableUntil: z.iso.datetime().nullable(),
  rows: z.array(importRowSchema),
});
export type ImportJob = z.infer<typeof importJobSchema>;

/** PUT .../imports/{importId}/rows/{line}/selection */
export const selectImportRowSchema = z.strictObject({ selection: importSelectionSchema });
export type SelectImportRowRequest = z.infer<typeof selectImportRowSchema>;

/** POST .../imports/{importId}/confirm: qué hacer con las filas que siguen sin decidir. */
export const confirmImportSchema = z.strictObject({
  unresolved: z.enum(['manual', 'skip']),
});
export type ConfirmImportRequest = z.infer<typeof confirmImportSchema>;
