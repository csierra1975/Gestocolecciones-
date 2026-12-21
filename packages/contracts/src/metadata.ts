import * as z from 'zod';

/**
 * GET /metadata/search: búsqueda de juegos. Primero en nuestro catálogo compartido y, si ahí no
 * hay nada, en el proveedor de metadatos. `skipCatalog=true` va directamente al proveedor.
 */
export const searchGamesQuerySchema = z.strictObject({
  text: z.string().trim().min(2).max(100),
  platform: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(20).default(10),
  skipCatalog: z.stringbool().default(false),
});
export type SearchGamesQuery = z.input<typeof searchGamesQuerySchema>;

/**
 * Candidato de una búsqueda. `sourceUrl` es la página del juego en el proveedor: la interfaz
 * la enlaza siempre como atribución (ADR 028). `coverUrl` apunta a la CDN del proveedor.
 */
export const gameCandidateSchema = z.object({
  provider: z.string(),
  externalId: z.string(),
  title: z.string(),
  releaseYear: z.number().int().nullable(),
  platformIds: z.array(z.uuid()),
  coverUrl: z.url().nullable(),
  sourceUrl: z.url(),
});
export type GameCandidate = z.infer<typeof gameCandidateSchema>;

/** `catalog`: juegos que ya están en nuestro catálogo compartido; `provider`: IGDB o RAWG. */
export const gameSearchSourceSchema = z.enum(['catalog', 'provider']);

export const gameSearchResultSchema = z.object({
  provider: z.string(),
  source: gameSearchSourceSchema,
  items: z.array(gameCandidateSchema),
});
export type GameSearchResult = z.infer<typeof gameSearchResultSchema>;

/** GET /metadata/games/{provider}/{externalId}: ficha completa para precargar el alta. */
export const gameDetailsSchema = gameCandidateSchema.extend({
  summary: z.string().nullable(),
  releaseDate: z.iso.date().nullable(),
  genres: z.array(z.string()),
  developers: z.array(z.string()),
  publishers: z.array(z.string()),
});
export type GameDetails = z.infer<typeof gameDetailsSchema>;

/**
 * POST /metadata/cover-identifications: lo que se ha leído en la foto de una portada y los
 * juegos que encaja (primero se busca en el catálogo compartido). `query` es el texto con el que se encontraron (o el primero que se probó);
 * `titles`, todos los textos candidatos, para que la persona pruebe otro.
 */
export const coverIdentificationSchema = z.object({
  titles: z.array(z.string()),
  query: z.string().nullable(),
  platformId: z.uuid().nullable(),
  provider: z.string().nullable(),
  source: gameSearchSourceSchema.nullable(),
  items: z.array(gameCandidateSchema),
});
export type CoverIdentification = z.infer<typeof coverIdentificationSchema>;
