import * as z from 'zod';

/** Máximo de filtros por búsqueda de obras. */
export const WORK_SEARCH_MAX_FILTERS = 10;

const workFilterSchema = z.string().regex(/^[a-z]\w{0,39}:.{1,100}$/);

/**
 * GET /metadata/types/{typeId}/search: búsqueda de obras de cualquier tipo de colección para el
 * alta asistida (ADR 084). Primero en el catálogo compartido y, si ahí no hay nada, en el
 * proveedor; `skipCatalog=true` va directo al proveedor. `filter` se puede repetir y lleva
 * `clave:valor` con los filtros que declara el tipo (`work.searchFilters`): `year:1982`.
 */
export const searchWorksQuerySchema = z.strictObject({
  text: z.string().trim().min(2).max(100),
  filter: z
    .union([workFilterSchema, z.array(workFilterSchema).max(WORK_SEARCH_MAX_FILTERS)])
    .optional(),
  /** Sin él, los que declare el tipo: hay muchas más cartas con el mismo nombre que películas. */
  limit: z.coerce.number().int().min(1).max(60).optional(),
  skipCatalog: z.stringbool().default(false),
});
export type SearchWorksQuery = z.input<typeof searchWorksQuerySchema>;

/**
 * Candidato de una búsqueda de obras. `subtitle` distingue dos resultados con el mismo título;
 * `facts` son los datos propios del tipo, según su definición (`work.facts`). `sourceUrl` es la
 * página de la obra en el proveedor: la interfaz la enlaza siempre como atribución (ADR 028).
 * `coverUrl` apunta a la CDN del proveedor.
 */
export const workCandidateSchema = z.object({
  provider: z.string(),
  externalId: z.string(),
  title: z.string(),
  subtitle: z.string().nullable(),
  releaseYear: z.number().int().nullable(),
  coverUrl: z.url().nullable(),
  sourceUrl: z.url(),
  facts: z.record(z.string(), z.unknown()),
});
export type WorkCandidate = z.infer<typeof workCandidateSchema>;

export const workSearchResultSchema = z.object({
  /** Proveedor que se cita, salgan de donde salgan los datos. */
  provider: z.string(),
  /** `catalog`: obras que ya tiene alguien (sin gastar cuota); `provider`: el proveedor. */
  source: z.enum(['catalog', 'provider']),
  items: z.array(workCandidateSchema),
});
export type WorkSearchResult = z.infer<typeof workSearchResultSchema>;

/** GET /metadata/types/{typeId}/works/{provider}/{externalId}: ficha para precargar el alta. */
export const workDetailsSchema = workCandidateSchema.extend({
  summary: z.string().nullable(),
  releaseDate: z.iso.date().nullable(),
});
export type WorkDetails = z.infer<typeof workDetailsSchema>;
