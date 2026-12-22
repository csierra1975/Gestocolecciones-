import * as z from 'zod';

/**
 * Respuestas de Scryfall (documentación en scryfall.com/docs/api/cards). Solo los campos que se
 * usan. En las cartas de dos caras, el nombre impreso y la imagen van en `card_faces`.
 */
const imagesSchema = z.object({ normal: z.url({ protocol: /^https$/ }).optional() });

const faceSchema = z.object({
  name: z.string(),
  printed_name: z.string().nullish(),
  mana_cost: z.string().nullish(),
  colors: z.array(z.string()).nullish(),
  image_uris: imagesSchema.nullish(),
});

export const scryfallCardSchema = z.object({
  lang: z.string(),
  name: z.string().min(1),
  printed_name: z.string().nullish(),
  released_at: z.string().nullish(),
  set: z.string(),
  set_name: z.string(),
  collector_number: z.string(),
  rarity: z.string(),
  mana_cost: z.string().nullish(),
  type_line: z.string().nullish(),
  printed_type_line: z.string().nullish(),
  colors: z.array(z.string()).nullish(),
  artist: z.string().nullish(),
  image_status: z.string().nullish(),
  image_uris: imagesSchema.nullish(),
  card_faces: z.array(faceSchema).nullish(),
});
export type ScryfallCard = z.infer<typeof scryfallCardSchema>;

/** Una carta con una forma inesperada se descarta sin perder las demás. */
export const scryfallListSchema = z.object({
  data: z.array(scryfallCardSchema.nullable().catch(null)),
});
