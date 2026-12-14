import * as z from 'zod';

export const platformTypeSchema = z.enum(['console', 'handheld', 'hybrid', 'pc', 'other']);
export type PlatformType = z.infer<typeof platformTypeSchema>;

/** Plataforma del catálogo. El nombre es propio (no se traduce). */
export const platformSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  manufacturer: z.string(),
  generation: z.number().int().nullable(),
  platformType: platformTypeSchema,
});
export type Platform = z.infer<typeof platformSchema>;

/** GET /platforms. */
export const platformListSchema = z.object({ items: z.array(platformSchema) });
export type PlatformList = z.infer<typeof platformListSchema>;
