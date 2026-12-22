import * as z from 'zod';

export const conditionGradeSchema = z.enum([
  'sealed',
  'like_new',
  'very_good',
  'good',
  'fair',
  'poor',
  'for_parts',
  // Escala de las cartas coleccionables (ADR 085), que comparte 'good' y 'poor' con la general.
  'mint',
  'near_mint',
  'excellent',
  'light_played',
  'played',
]);
export type ConditionGrade = z.infer<typeof conditionGradeSchema>;

export const sealTypeSchema = z.enum(['factory', 'resealed', 'unknown']);
export type SealType = z.infer<typeof sealTypeSchema>;

/** Estado de conservación detallado. Componentes y defectos según la clase del ítem. */
export const conditionReportSchema = z.strictObject({
  grade: conditionGradeSchema,
  seal: sealTypeSchema.optional(),
  components: z
    .array(
      z.strictObject({
        component: z.string().max(50),
        grade: z.union([conditionGradeSchema, z.literal('missing')]),
      }),
    )
    .max(20)
    .optional(),
  defects: z
    .array(z.strictObject({ defect: z.string().max(50), component: z.string().max(50).optional() }))
    .max(50)
    .optional(),
  professionalGrading: z
    .strictObject({ company: z.string().max(100), grade: z.string().max(100) })
    .optional(),
  notes: z.string().max(4000).optional(),
});
export type ConditionReport = z.infer<typeof conditionReportSchema>;

/** Importe en unidades mínimas (céntimos) como entero más su moneda ISO 4217. */
export const moneySchema = z.strictObject({
  amountMinor: z.number().int(),
  currency: z.string().length(3),
});
export type Money = z.infer<typeof moneySchema>;

export const itemStatusSchema = z.enum(['owned', 'wishlist', 'sold', 'lent', 'ordered']);
export type ItemStatus = z.infer<typeof itemStatusSchema>;

/** Origen de los datos: `manual` o el id de un proveedor de metadatos registrado (ADR 084). */
export const itemSourceSchema = z.string().regex(/^[a-z][a-z0-9_-]{0,39}$/);
export type ItemSource = z.infer<typeof itemSourceSchema>;

// Límites de transporte; las reglas de negocio las aplica el backend con códigos por campo.
const title = z.string().max(400);
const description = z.string().max(20_000);
const tags = z.array(z.string().max(100)).max(50);
const purchasePlace = z.string().max(400);
const acquiredAt = z.string().max(10);

/** POST /collections/{collectionId}/items: alta manual o asistida (con `metadata`). */
export const createItemRequestSchema = z.strictObject({
  kind: z.string().min(1).max(50),
  title,
  description: description.nullable().optional(),
  status: itemStatusSchema.optional(),
  quantity: z.number().int().optional(),
  condition: conditionReportSchema.nullable().optional(),
  acquiredAt: acquiredAt.nullable().optional(),
  tags: tags.optional(),
  purchasePrice: moneySchema.nullable().optional(),
  purchasePlace: purchasePlace.nullable().optional(),
  /** Campos específicos de la clase; se validan contra el esquema del tipo. */
  attributes: z.record(z.string(), z.unknown()),
  /** Campos personalizados de la colección; se validan contra sus definiciones. */
  customValues: z.record(z.string(), z.unknown()).optional(),
  /** Oculta el ítem cuando la colección se comparte. */
  hidden: z.boolean().optional(),
  /** Alta asistida: juego elegido en el buscador. Enlaza el ítem con su ficha del catálogo. */
  metadata: z
    .strictObject({ provider: z.string().max(40), externalId: z.string().max(40) })
    .optional(),
});
export type CreateItemRequest = z.infer<typeof createItemRequestSchema>;

/**
 * PATCH /collections/{collectionId}/items/{itemId} con JSON Merge Patch: una clave ausente no
 * cambia y `null` borra (también dentro de `attributes` y `customValues`). La clase no se puede cambiar.
 */
export const updateItemRequestSchema = z.strictObject({
  title: title.optional(),
  description: description.nullable().optional(),
  status: itemStatusSchema.optional(),
  quantity: z.number().int().optional(),
  condition: conditionReportSchema.nullable().optional(),
  acquiredAt: acquiredAt.nullable().optional(),
  tags: tags.optional(),
  purchasePrice: moneySchema.nullable().optional(),
  purchasePlace: purchasePlace.nullable().optional(),
  attributes: z.record(z.string(), z.unknown()).optional(),
  customValues: z.record(z.string(), z.unknown()).optional(),
  hidden: z.boolean().optional(),
});
export type UpdateItemRequest = z.infer<typeof updateItemRequestSchema>;

export const itemSchema = z.object({
  id: z.uuid(),
  collectionId: z.uuid(),
  kind: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  status: itemStatusSchema,
  quantity: z.number().int(),
  condition: conditionReportSchema.nullable(),
  acquiredAt: z.iso.date().nullable(),
  tags: z.array(z.string()),
  purchasePrice: moneySchema.nullable(),
  purchasePlace: z.string().nullable(),
  attributes: z.record(z.string(), z.unknown()),
  /** Valores de los campos personalizados (la interfaz muestra los que la colección define hoy). */
  customValues: z.record(z.string(), z.unknown()),
  platformId: z.uuid().nullable(),
  catalogEntryId: z.uuid().nullable(),
  source: itemSourceSchema,
  /** Oculto cuando la colección se comparte. */
  hidden: z.boolean(),
  /**
   * Acuerdo abierto que reserva el ítem (ADR 074), o null. Mientras lo está no se puede borrar,
   * cambiar de estado, intercambiar, prestar ni poner en otro acuerdo.
   */
  lockedByAgreementId: z.uuid().nullable(),
  version: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Item = z.infer<typeof itemSchema>;

export const itemSortFieldSchema = z.enum(['createdAt', 'updatedAt', 'title']);
export type ItemSortField = z.infer<typeof itemSortFieldSchema>;

/** Datos por los que se puede agrupar el listado de una colección propia (ADR 076). */
export const itemGroupingSchema = z.enum([
  'platform',
  'releaseYear',
  'setName',
  'authors',
  'status',
  'value',
]);
export type ItemGrouping = z.infer<typeof itemGroupingSchema>;

/** Orden del listado de una colección propia: el de las vistas públicas y el de los grupos. */
export const itemListSortSchema = z.enum([
  ...itemSortFieldSchema.options,
  ...itemGroupingSchema.options,
]);
export type ItemListSort = z.infer<typeof itemListSortSchema>;

/** Clave del grupo de los ítems sin ese dato (sin plataforma, sin año, sin precio). */
export const NO_GROUP_VALUE = 'none';

/** Prefijo de los filtros por campos específicos en la URL: `attr.region=pal`. */
export const ATTRIBUTE_FILTER_PREFIX = 'attr.';

/** Prefijo de los filtros por campos propios de la colección: `cf.cf_a1b2c3d4=o_x9y8z7w6`. */
export const CUSTOM_FIELD_FILTER_PREFIX = 'cf.';

/**
 * GET /collections/{collectionId}/items. Además de estos parámetros admite filtros por campos
 * específicos con el prefijo `attr.` (p. ej. `attr.region=pal&attr.hasManual=true`).
 */
export const listItemsQuerySchema = z.strictObject({
  kind: z.string().max(50).optional(),
  platform: z.uuid().optional(),
  status: itemStatusSchema.optional(),
  q: z.string().max(200).optional(),
  sort: itemListSortSchema.default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
  /** Junta los ítems por este dato; `sort` ordena dentro de cada grupo. */
  group: itemGroupingSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().max(1000).optional(),
});
export type ListItemsQuery = z.input<typeof listItemsQuerySchema>;

/** Lo que el listado enseña de la ficha compartida de la obra, con su proveedor (ADR 028). */
export const itemWorkSchema = z.object({
  coverUrl: z.url().nullable(),
  releaseYear: z.number().int().nullable(),
  provider: z.string().nullable(),
  /** Lo que la distingue de otra con el mismo título: «151 · 025», el título original... */
  subtitle: z.string().nullable(),
});
export type ItemWork = z.infer<typeof itemWorkSchema>;

export const listedItemSchema = itemSchema.extend({
  /** null si el ítem no está ligado a ninguna ficha. */
  work: itemWorkSchema.nullable(),
  /** Clave de su grupo (una de `groups`), o null si no se ha pedido agrupar. */
  group: z.string().nullable(),
});
export type ListedItem = z.infer<typeof listedItemSchema>;

/**
 * Página de ítems. `nextCursor` es opaco; null si no hay más. `groups` son todos los grupos del
 * listado en su orden, no solo los de esta página, y está vacío sin `group`. La clave es el id
 * de la plataforma, el año, la expansión, el estado, el tramo de precio `desde-hasta` en unidades mínimas de la
 * moneda de la colección (`1000-2500`; el último, `25000-`) o `none`.
 */
export const itemPageSchema = z.object({
  items: z.array(listedItemSchema),
  groups: z.array(z.object({ key: z.string(), count: z.number().int() })),
  nextCursor: z.string().nullable(),
});
export type ItemPage = z.infer<typeof itemPageSchema>;
