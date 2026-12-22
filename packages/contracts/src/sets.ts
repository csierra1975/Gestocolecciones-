import * as z from 'zod';

export const SET_NAME_MAX_LENGTH = 80;
export const SET_ENTRY_TITLE_MAX_LENGTH = 120;
/** Entradas por set (caben las expansiones de cartas más grandes) y sets por persona. */
export const MAX_SET_ENTRIES = 1000;
export const MAX_SETS = 50;

const entryInputSchema = z.strictObject({
  title: z.string().max(SET_ENTRY_TITLE_MAX_LENGTH * 2),
  /** Con ficha de catálogo, el ítem encaja aunque el título no sea idéntico. */
  catalogEntryId: z.uuid().optional(),
});

/**
 * POST y PUT de un set: una lista de lo que hay que reunir dentro de una de mis colecciones.
 * El PUT sustituye el nombre y la lista entera.
 */
export const saveSetRequestSchema = z.strictObject({
  collectionId: z.uuid(),
  name: z.string().max(SET_NAME_MAX_LENGTH * 2),
  entries: z.array(entryInputSchema).max(MAX_SET_ENTRIES),
});
export type SaveSetRequest = z.infer<typeof saveSetRequestSchema>;

export const setProgressSchema = z.object({
  total: z.number().int(),
  owned: z.number().int(),
  /** Porcentaje redondeado (0 si el set está vacío). */
  percent: z.number().int(),
});
export type SetProgress = z.infer<typeof setProgressSchema>;

export const setSummarySchema = z.object({
  id: z.uuid(),
  collectionId: z.uuid(),
  name: z.string(),
  progress: setProgressSchema,
  createdAt: z.iso.datetime(),
});
export type SetSummary = z.infer<typeof setSummarySchema>;

export const setEntrySchema = z.object({
  title: z.string(),
  catalogEntryId: z.uuid().nullable(),
  /** ¿Hay en la colección un ítem propio que encaje con esta entrada? */
  owned: z.boolean(),
});
export type SetEntry = z.infer<typeof setEntrySchema>;

export const setDetailSchema = setSummarySchema.extend({
  entries: z.array(setEntrySchema),
});
export type SetDetail = z.infer<typeof setDetailSchema>;

export const setListSchema = z.object({ items: z.array(setSummarySchema) });
export type SetList = z.infer<typeof setListSchema>;
