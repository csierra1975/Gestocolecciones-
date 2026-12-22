import * as z from 'zod';

export const NEWS_SOURCE_NAME_MAX_LENGTH = 80;

/**
 * POST /admin/news/sources: registra una fuente RSS o Atom. Solo `https`, sin credenciales ni
 * puerto distinto del 443 (ADR 047).
 */
export const createNewsSourceRequestSchema = z.strictObject({
  name: z
    .string()
    .min(1)
    .max(NEWS_SOURCE_NAME_MAX_LENGTH * 2),
  url: z.string().min(1).max(500),
});
export type CreateNewsSourceRequest = z.infer<typeof createNewsSourceRequestSchema>;

export const newsSourceSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  url: z.string(),
  /** Última descarga correcta, o null si todavía no ha habido ninguna. */
  lastFetchedAt: z.iso.datetime().nullable(),
  /** Motivo del último fallo (código estable) o null si la última descarga fue bien. */
  lastError: z.string().nullable(),
  consecutiveFailures: z.number().int(),
  createdAt: z.iso.datetime(),
});
export type NewsSource = z.infer<typeof newsSourceSchema>;

export const newsSourceListSchema = z.object({ items: z.array(newsSourceSchema) });
export type NewsSourceList = z.infer<typeof newsSourceListSchema>;

export const newsItemSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  /** Resumen en texto plano, ya saneado. */
  summary: z.string().nullable(),
  /** Enlace a la noticia original (`http` o `https`): se abre fuera, sin vista previa. */
  url: z.string(),
  /** Quién firma la noticia, si el feed lo dice. */
  author: z.string().nullable(),
  source: z.object({ id: z.uuid(), name: z.string() }),
  publishedAt: z.iso.datetime(),
});
export type NewsItem = z.infer<typeof newsItemSchema>;

export const listNewsQuerySchema = z.strictObject({
  sourceId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(500).optional(),
});
export type ListNewsQuery = z.input<typeof listNewsQuerySchema>;

export const newsPageSchema = z.object({
  items: z.array(newsItemSchema),
  nextCursor: z.string().nullable(),
});
export type NewsPage = z.infer<typeof newsPageSchema>;

/** Resultado de refrescar una fuente a mano. */
export const refreshNewsSourceResponseSchema = z.object({
  source: newsSourceSchema,
  added: z.number().int(),
});
export type RefreshNewsSourceResponse = z.infer<typeof refreshNewsSourceResponseSchema>;
