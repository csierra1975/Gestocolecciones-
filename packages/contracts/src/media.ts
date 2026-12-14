import { z } from 'zod';

/**
 * Foto de un ítem. `url` es una dirección firmada de corta duración (caduca en
 * `urlExpiresAt`): hay que volver a pedir la lista para renovarla.
 */
export const photoSchema = z.object({
  id: z.uuid(),
  itemId: z.uuid(),
  url: z.string(),
  urlExpiresAt: z.iso.datetime(),
  contentType: z.string(),
  width: z.number().int(),
  height: z.number().int(),
  sizeBytes: z.number().int(),
  createdAt: z.iso.datetime(),
});
export type Photo = z.infer<typeof photoSchema>;

export const photoListSchema = z.object({ items: z.array(photoSchema) });
export type PhotoList = z.infer<typeof photoListSchema>;
