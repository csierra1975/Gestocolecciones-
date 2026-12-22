import * as z from 'zod';

/** Proveedor del que salen los datos de una ficha y la página de la obra en él (ADR 028). */
export const catalogEntrySourceSchema = z.object({
  provider: z.string(),
  url: z.url().nullable(),
});
export type CatalogEntrySource = z.infer<typeof catalogEntrySourceSchema>;

/**
 * GET /catalog/entries/{entryId}: ficha compartida de una obra con los datos del proveedor.
 * La interfaz cita siempre `sources` con un enlace; `fetchedAt` es la última consulta.
 */
export const catalogEntrySchema = z.object({
  id: z.uuid(),
  kind: z.string(),
  title: z.string(),
  coverUrl: z.url().nullable(),
  summary: z.string().nullable(),
  releaseDate: z.iso.date().nullable(),
  genres: z.array(z.string()),
  developers: z.array(z.string()),
  publishers: z.array(z.string()),
  /** Películas: título original (si es otro), duración, dirección y reparto principal. */
  originalTitle: z.string().nullable(),
  runtimeMinutes: z.number().int().positive().nullable(),
  directors: z.array(z.string()),
  cast: z.array(z.string()),
  /** Datos propios del tipo, según su definición (`work.facts`). Sustituye a los fijos (ADR 084). */
  facts: z.record(z.string(), z.unknown()),
  sources: z.array(catalogEntrySourceSchema),
  fetchedAt: z.iso.datetime().nullable(),
});
export type CatalogEntry = z.infer<typeof catalogEntrySchema>;
