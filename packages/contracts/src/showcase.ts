import * as z from 'zod';
import { customFieldDataTypeSchema } from './collections.js';
import { conditionReportSchema, itemSortFieldSchema, itemStatusSchema } from './items.js';

/*
 * Vistas públicas de colecciones e ítems (sin cuenta). Son DTO propios, no los del dueño:
 * nunca llevan precio ni lugar de compra, fecha de adquisición, números de serie, campos
 * propios privados, versión ni datos de la cuenta.
 */

/** Quién comparte la colección: su perfil público, o null si aún no lo ha creado. */
export const publicOwnerSchema = z.object({
  handle: z.string(),
  displayName: z.string().nullable(),
});
export type PublicOwner = z.infer<typeof publicOwnerSchema>;

/** Campo propio público: la definición, sin restricciones de edición. */
export const publicCustomFieldSchema = z.object({
  key: z.string(),
  label: z.string(),
  dataType: customFieldDataTypeSchema,
  options: z.array(z.object({ value: z.string(), label: z.string() })).optional(),
});
export type PublicCustomField = z.infer<typeof publicCustomFieldSchema>;

/** Resumen de una colección pública en el perfil de su dueña. */
export const publicCollectionSummarySchema = z.object({
  /** Con enlace, el identificador del enlace; el id de la colección solo si es pública. */
  id: z.uuid(),
  typeId: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  itemCount: z.number().int(),
  publishedAt: z.iso.datetime().nullable(),
});
export type PublicCollectionSummary = z.infer<typeof publicCollectionSummarySchema>;

/** GET /profiles/{handle}/collections: colecciones públicas y contadores del perfil. */
export const publicCollectionListSchema = z.object({
  items: z.array(publicCollectionSummarySchema),
  totals: z.object({ collections: z.number().int(), items: z.number().int() }),
});
export type PublicCollectionList = z.infer<typeof publicCollectionListSchema>;

/** GET /public/collections/{collectionId}: colección compartida por enlace o pública. */
export const publicCollectionSchema = publicCollectionSummarySchema.extend({
  visibility: z.enum(['unlisted', 'public']),
  owner: publicOwnerSchema.nullable(),
  customFields: z.array(publicCustomFieldSchema),
});
export type PublicCollection = z.infer<typeof publicCollectionSchema>;

export const publicItemSchema = z.object({
  id: z.uuid(),
  collectionId: z.uuid(),
  kind: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  status: itemStatusSchema,
  quantity: z.number().int(),
  condition: conditionReportSchema.nullable(),
  tags: z.array(z.string()),
  /** Solo los campos del tipo que no son privados. */
  attributes: z.record(z.string(), z.unknown()),
  /** Solo los campos propios públicos. */
  customValues: z.record(z.string(), z.unknown()),
  platformId: z.uuid().nullable(),
  catalogEntryId: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
});
export type PublicItem = z.infer<typeof publicItemSchema>;

/** GET /public/collections/{collectionId}/items. */
export const listPublicItemsQuerySchema = z.strictObject({
  sort: itemSortFieldSchema.default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().max(1000).optional(),
});
export type ListPublicItemsQuery = z.input<typeof listPublicItemsQuerySchema>;

export const publicItemPageSchema = z.object({
  items: z.array(publicItemSchema),
  nextCursor: z.string().nullable(),
});
export type PublicItemPage = z.infer<typeof publicItemPageSchema>;

/** Idiomas de las tarjetas para redes (ADR 061): el de quien comparte. */
export const SHARE_LANGS = ['es', 'en'] as const;

/** Query de las páginas y tarjetas para redes: el idioma de sus rótulos. */
export const shareQuerySchema = z.object({ lang: z.enum(SHARE_LANGS).default('es') });
export type ShareQuery = z.infer<typeof shareQuerySchema>;
