import { z } from 'zod';

/** Respuestas de IGDB v4: datos externos no confiables, se validan antes de usarlos. */
const coverSchema = z.object({ image_id: z.string().regex(/^[\w-]+$/) });
/** Etiqueta expandida (`genres.name`, `themes.name`...): solo el nombre, recortado. */
const tagsSchema = z
  .array(z.object({ name: z.string().transform((name) => name.trim().slice(0, 80)) }))
  .optional();

export const igdbSearchGameSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1),
  slug: z
    .string()
    .regex(/^[\w-]+$/)
    .optional(),
  url: z.url().optional(),
  first_release_date: z.number().int().optional(),
  platforms: z.array(z.number().int()).optional(),
  cover: coverSchema.optional(),
  genres: tagsSchema,
  themes: tagsSchema,
  game_modes: tagsSchema,
  player_perspectives: tagsSchema,
  keywords: tagsSchema,
});

export const igdbGameDetailsSchema = igdbSearchGameSchema.extend({
  summary: z.string().optional(),
  involved_companies: z
    .array(
      z.object({
        developer: z.boolean().optional(),
        publisher: z.boolean().optional(),
        company: z.object({ name: z.string() }).optional(),
      }),
    )
    .optional(),
});

export const igdbSearchResponseSchema = z.array(igdbSearchGameSchema);
export const igdbDetailsResponseSchema = z.array(igdbGameDetailsSchema);

export type IgdbSearchGame = z.infer<typeof igdbSearchGameSchema>;
export type IgdbGameDetails = z.infer<typeof igdbGameDetailsSchema>;
