import * as z from 'zod';

/** Formatos de exportación: CSV (mismas columnas que la importación) o JSON completo. */
export const exportFormatSchema = z.enum(['csv', 'json']);
export type ExportFormat = z.infer<typeof exportFormatSchema>;

/** Estado de una exportación: se prepara en segundo plano y queda lista para descargar. */
export const exportStatusSchema = z.enum(['preparing', 'ready', 'failed']);
export type ExportStatus = z.infer<typeof exportStatusSchema>;

export const startExportSchema = z.strictObject({ format: exportFormatSchema });
export type StartExportRequest = z.infer<typeof startExportSchema>;

export const exportJobSchema = z.object({
  id: z.uuid(),
  collectionId: z.uuid(),
  format: exportFormatSchema,
  status: exportStatusSchema,
  /** Nombre del fichero que se descarga, cuando está listo. */
  fileName: z.string().nullable(),
  itemCount: z.int().nullable(),
  createdAt: z.iso.datetime(),
  completedAt: z.iso.datetime().nullable(),
  /** Hasta cuándo se puede descargar. */
  expiresAt: z.iso.datetime().nullable(),
});
export type ExportJob = z.infer<typeof exportJobSchema>;
