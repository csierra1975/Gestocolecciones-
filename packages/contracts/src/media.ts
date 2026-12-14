import { z } from 'zod';

/** Tamaño máximo de una foto subida (antes de reprocesarla). */
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

/** Tipos que se aceptan, comprobados por su firma (magic bytes), no por la extensión. */
export const PHOTO_ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

/** Fotos como mucho por ítem. */
export const MAX_PHOTOS_PER_ITEM = 12;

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
