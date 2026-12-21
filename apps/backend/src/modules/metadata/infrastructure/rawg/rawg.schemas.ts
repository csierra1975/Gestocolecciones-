import { z } from 'zod';

/**
 * Respuestas de RAWG (api.rawg.io/api, documentación en rawg.io/apidocs). Solo los campos
 * que se usan; el resto se ignora. Cualquier otra forma se trata como servicio no disponible.
 */
const named = z.object({ name: z.string() });

/** Etiqueta de RAWG: las hay en varios idiomas; solo se usan las inglesas, como los géneros. */
const rawgTag = z.object({
  name: z.string().transform((name) => name.trim().slice(0, 80)),
  language: z.string().nullish(),
});

const rawgPlatformEntry = z.object({ platform: z.object({ id: z.number().int() }) });

export const rawgSearchGameSchema = z.object({
  id: z.number().int().positive(),
  slug: z.string().regex(/^[\w-]+$/),
  name: z.string().min(1),
  released: z.string().nullish(),
  background_image: z.string().nullish(),
  platforms: z.array(rawgPlatformEntry).nullish(),
  genres: z.array(named).nullish(),
  tags: z.array(rawgTag).nullish(),
});
export type RawgSearchGame = z.infer<typeof rawgSearchGameSchema>;

export const rawgSearchResponseSchema = z.object({ results: z.array(rawgSearchGameSchema) });

export const rawgGameDetailsSchema = rawgSearchGameSchema.extend({
  description_raw: z.string().nullish(),
  developers: z.array(named).nullish(),
  publishers: z.array(named).nullish(),
});
export type RawgGameDetails = z.infer<typeof rawgGameDetailsSchema>;
