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
  /** Componente que enseña la foto (caja, manual...), o null si es general. */
  component: z.string().nullable(),
  /** Defectos que se ven en la foto. */
  defects: z.array(z.string()),
});
export type Photo = z.infer<typeof photoSchema>;

export const photoListSchema = z.object({ items: z.array(photoSchema) });
export type PhotoList = z.infer<typeof photoListSchema>;

export const PHOTO_TAG_MAX_LENGTH = 40;
export const MAX_PHOTO_DEFECTS = 10;

/**
 * PATCH de una foto: qué componente enseña y qué defectos se ven en ella. Sustituye lo anterior;
 * `component: null` y `defects: []` la dejan como foto general. Los valores son los de la clase
 * del ítem (los mismos que el estado de conservación).
 */
export const tagPhotoRequestSchema = z.strictObject({
  component: z.string().max(PHOTO_TAG_MAX_LENGTH).nullable(),
  defects: z.array(z.string().max(PHOTO_TAG_MAX_LENGTH)).max(MAX_PHOTO_DEFECTS * 2),
});
export type TagPhotoRequest = z.infer<typeof tagPhotoRequestSchema>;
