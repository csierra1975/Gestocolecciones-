import * as z from 'zod';
import { profileSummarySchema } from './profiles.js';

/** Una novedad del portal o del feed: solo contenido público de personas con perfil. */
export const activityEntrySchema = z.object({
  id: z.uuid(),
  type: z.enum(['item_added', 'collection_published']),
  occurredAt: z.iso.datetime(),
  actor: profileSummarySchema,
  collection: z.object({ id: z.uuid(), name: z.string() }),
  /** Vista previa de los ítems añadidos (vacía al publicar una colección). */
  items: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      kind: z.string(),
      platformId: z.uuid().nullable(),
    }),
  ),
  /** Cuántos ítems se añadieron en total en esta novedad. */
  itemCount: z.number().int(),
});
export type ActivityEntry = z.infer<typeof activityEntrySchema>;

/** GET /portal y GET /me/feed. */
export const listActivityQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(500).optional(),
});
export type ListActivityQuery = z.input<typeof listActivityQuerySchema>;

export const activityPageSchema = z.object({
  items: z.array(activityEntrySchema),
  nextCursor: z.string().nullable(),
});
export type ActivityPage = z.infer<typeof activityPageSchema>;
