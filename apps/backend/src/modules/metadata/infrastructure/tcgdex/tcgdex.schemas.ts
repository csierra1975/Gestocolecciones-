import * as z from 'zod';

/**
 * Respuestas de la API GraphQL de TCGdex (tcgdex.dev, esquema en
 * github.com/tcgdex/cards-database). Solo los campos que se piden.
 */
export const tcgdexCardSchema = z.object({
  id: z.string(),
  localId: z.string(),
  name: z.string().min(1),
  image: z.string().nullish(),
  set: z.object({ id: z.string(), name: z.string() }),
});
export type TcgdexCard = z.infer<typeof tcgdexCardSchema>;

export const tcgdexCardDetailsSchema = tcgdexCardSchema.extend({
  rarity: z.string().nullish(),
  category: z.string().nullish(),
  illustrator: z.string().nullish(),
  description: z.string().nullish(),
  effect: z.string().nullish(),
  hp: z.number().nullish(),
  types: z.array(z.string()).nullish(),
});
export type TcgdexCardDetails = z.infer<typeof tcgdexCardDetailsSchema>;

const setSchema = z.object({
  id: z.string(),
  releaseDate: z.string().nullish(),
  serie: z.object({ id: z.string() }),
});
export type TcgdexSet = z.infer<typeof setSchema>;

/** Una carta o expansión con una forma inesperada se descarta sin perder las demás. */
const listOf = <T extends z.ZodType>(item: T) => z.array(item.nullable().catch(null)).nullable();

export const tcgdexSearchSchema = z.object({
  data: z.object({
    local: listOf(tcgdexCardSchema),
    fallback: listOf(tcgdexCardSchema),
    sets: listOf(setSchema),
  }),
});

export const tcgdexDetailsSchema = z.object({
  data: z.object({
    local: tcgdexCardDetailsSchema.nullable(),
    fallback: tcgdexCardDetailsSchema.nullable(),
    set: setSchema.nullable(),
  }),
});
