import * as z from 'zod';

/** Máximo de etiquetas por búsqueda de juegos y longitud de cada una. */
export const GAME_SEARCH_MAX_TAGS = 5;
export const GAME_TAG_MAX_LENGTH = 40;

/**
 * GET /metadata/search: búsqueda de juegos. Primero en nuestro catálogo compartido y, si ahí no
 * hay nada, en el proveedor de metadatos. `skipCatalog=true` va directamente al proveedor.
 * `tags` (separadas por comas, hasta 5) deja solo los juegos que tienen todas esas etiquetas
 * (géneros, temas, modos, perspectivas o palabras clave del proveedor): sirve para
 * desambiguar entre juegos con el mismo nombre.
 */
export const searchGamesQuerySchema = z.strictObject({
  text: z.string().trim().min(2).max(100),
  platform: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(20).default(10),
  skipCatalog: z.stringbool().default(false),
  tags: z
    .string()
    .max(GAME_SEARCH_MAX_TAGS * (GAME_TAG_MAX_LENGTH + 1))
    .transform((value) =>
      value
        .split(',')
        .map((tag) => tag.trim())
        .filter((tag) => tag.length > 0),
    )
    .pipe(z.array(z.string().max(GAME_TAG_MAX_LENGTH)).max(GAME_SEARCH_MAX_TAGS))
    .optional(),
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
  /** Etiquetas descriptivas del proveedor (en su idioma) para distinguir juegos homónimos. */
  tags: z.array(z.string()),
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

/**
 * Datos de la copia que la persona dijo al dictar el juego, con los valores de los campos del
 * tipo Videojuegos (`format`, `completeness`, `edition`), para precargar el alta. `null` si no
 * se dijo.
 */
export const voiceCopyHintsSchema = z.object({
  format: z.enum(['physical', 'digital']).nullable(),
  completeness: z.enum(['loose', 'boxed', 'complete', 'sealed']).nullable(),
  edition: z.string().nullable(),
});
export type VoiceCopyHints = z.infer<typeof voiceCopyHintsSchema>;

/**
 * POST /metadata/voice-identifications: lo que se entendió al dictar un juego y los juegos que
 * encajan (primero se busca en el catálogo compartido). `transcript` es la transcripción tal
 * cual; `query`, el título que se sacó de ella. Los candidatos vienen ordenados: primero los
 * que coinciden con el año, la plataforma y la edición dichos.
 */
export const voiceIdentificationSchema = z.object({
  transcript: z.string(),
  query: z.string().nullable(),
  platformId: z.uuid().nullable(),
  releaseYear: z.number().int().nullable(),
  copy: voiceCopyHintsSchema,
  provider: z.string().nullable(),
  source: gameSearchSourceSchema.nullable(),
  items: z.array(gameCandidateSchema),
});
export type VoiceIdentification = z.infer<typeof voiceIdentificationSchema>;

/**
 * GET /metadata/movies/search: búsqueda de películas para el alta asistida. Primero en el
 * catálogo compartido; `skipCatalog=true` va directo al proveedor (TMDB). `year` acota los
 * remakes y homónimas.
 */
export const searchMoviesQuerySchema = z.strictObject({
  text: z.string().trim().min(2).max(100),
  year: z.coerce.number().int().min(1870).max(2200).optional(),
  limit: z.coerce.number().int().min(1).max(20).default(10),
  skipCatalog: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});
export type SearchMoviesQuery = z.input<typeof searchMoviesQuerySchema>;

/**
 * Candidato de una búsqueda de películas. `sourceUrl` es la página de la película en el
 * proveedor: la interfaz la enlaza siempre como atribución (ADR 070). `posterUrl` apunta a la
 * CDN del proveedor.
 */
export const movieCandidateSchema = z.object({
  provider: z.string(),
  externalId: z.string(),
  title: z.string(),
  originalTitle: z.string().nullable(),
  releaseYear: z.number().int().nullable(),
  posterUrl: z.url().nullable(),
  sourceUrl: z.url(),
});
export type MovieCandidate = z.infer<typeof movieCandidateSchema>;

export const movieSearchResultSchema = z.object({
  provider: z.string(),
  /** `catalog`: películas que ya tiene alguien (sin gastar cuota); `provider`: TMDB. */
  source: z.enum(['catalog', 'provider']),
  items: z.array(movieCandidateSchema),
});
export type MovieSearchResult = z.infer<typeof movieSearchResultSchema>;

/** GET /metadata/movies/{provider}/{externalId}: ficha completa para precargar el alta. */
export const movieDetailsSchema = movieCandidateSchema.extend({
  summary: z.string().nullable(),
  releaseDate: z.iso.date().nullable(),
  runtimeMinutes: z.number().int().positive().nullable(),
  genres: z.array(z.string()),
  directors: z.array(z.string()),
  cast: z.array(z.string()),
});
export type MovieDetails = z.infer<typeof movieDetailsSchema>;
