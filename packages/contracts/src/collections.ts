import * as z from 'zod';

// Límites de transporte; las reglas de negocio (recorte, vacío, moneda ISO 4217) las aplica
// el backend y responde con códigos por campo.
const name = z.string().max(200);
const description = z.string().max(4000);
const currency = z.string().length(3);

/**
 * Quién ve una colección: solo su dueña (`private`, por defecto), quien tenga el enlace
 * (`unlisted`) o cualquiera, y entonces sale en el perfil y en el portal (`public`).
 */
export const collectionVisibilitySchema = z.enum(['private', 'unlisted', 'public']);
export type CollectionVisibility = z.infer<typeof collectionVisibilitySchema>;

/** POST /collections. Moneda por defecto: EUR. */
export const createCollectionRequestSchema = z.strictObject({
  typeId: z.string().min(1).max(50),
  name,
  description: description.nullable().optional(),
  currency: currency.optional(),
});
export type CreateCollectionRequest = z.infer<typeof createCollectionRequestSchema>;

/**
 * PATCH /collections/{id} con JSON Merge Patch: una clave ausente no cambia y
 * `description: null` la borra. El tipo no se puede cambiar.
 */
export const updateCollectionRequestSchema = z.strictObject({
  name: name.optional(),
  description: description.nullable().optional(),
  currency: currency.optional(),
  visibility: collectionVisibilitySchema.optional(),
});
export type UpdateCollectionRequest = z.infer<typeof updateCollectionRequestSchema>;

/** Tipos de dato que admiten los campos personalizados. */
export const customFieldDataTypeSchema = z.enum([
  'text',
  'longText',
  'number',
  'money',
  'date',
  'boolean',
  'select',
  'multiselect',
  'url',
  'rating',
]);
export type CustomFieldDataType = z.infer<typeof customFieldDataTypeSchema>;

export const customFieldConstraintsSchema = z.strictObject({
  maxLength: z.number().int().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  integer: z.boolean().optional(),
});

/**
 * Campo personalizado de una colección. La etiqueta la escribe la persona (no es una clave de
 * traducción). `key` y los `value` de las opciones son inmutables: los ítems guardan sus
 * valores por clave.
 */
export const customFieldSchema = z.object({
  key: z.string(),
  label: z.string(),
  dataType: customFieldDataTypeSchema,
  required: z.boolean(),
  /** Si su valor se ve en la colección compartida. Los importes son privados por defecto. */
  public: z.boolean(),
  options: z.array(z.object({ value: z.string(), label: z.string() })).optional(),
  constraints: customFieldConstraintsSchema.optional(),
});
export type CustomField = z.infer<typeof customFieldSchema>;

/**
 * PUT /collections/{id}/custom-fields con If-Match: la lista completa, en orden. Un campo sin
 * `key` (u opción sin `value`) es nuevo; quitar uno de la lista lo elimina.
 */
export const updateCustomFieldsRequestSchema = z.strictObject({
  fields: z
    .array(
      z.strictObject({
        key: z.string().max(20).optional(),
        label: z.string().max(200),
        dataType: z.string().max(20),
        required: z.boolean().optional(),
        public: z.boolean().optional(),
        options: z
          .array(
            z.strictObject({ value: z.string().max(20).optional(), label: z.string().max(200) }),
          )
          .max(100)
          .optional(),
        constraints: customFieldConstraintsSchema.optional(),
      }),
    )
    .max(100),
});
export type UpdateCustomFieldsRequest = z.infer<typeof updateCustomFieldsRequestSchema>;

export const collectionSchema = z.object({
  id: z.uuid(),
  typeId: z.string(),
  typeVersion: z.number().int(),
  name: z.string(),
  description: z.string().nullable(),
  currency: z.string(),
  customFields: z.array(customFieldSchema),
  visibility: collectionVisibilitySchema,
  /** Identificador de su enlace para compartir (`/c/{shareId}`); cambia al renovarlo. */
  shareId: z.uuid(),
  /** Cuándo pasó a pública por primera vez; null si nunca lo ha sido. */
  publishedAt: z.iso.datetime().nullable(),
  version: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Collection = z.infer<typeof collectionSchema>;

/** GET /collections. */
export const collectionListSchema = z.object({ items: z.array(collectionSchema) });
export type CollectionList = z.infer<typeof collectionListSchema>;

/** Recuento por un valor; `key` null agrupa los ítems sin ese dato. */
export const countBySchema = z.object({ key: z.string().nullable(), count: z.number().int() });

/** Suma de importes en una moneda. */
export const moneyTotalSchema = z.object({
  currency: z.string(),
  amountMinor: z.number().int(),
  items: z.number().int(),
});

/** Suma de importes de varias monedas pasada a una sola (ADR 075). */
export const convertedTotalSchema = z.object({
  amountMinor: z.number().int(),
  items: z.number().int(),
  /** Monedas sin tipo de referencia: no se han podido convertir y quedan fuera de la suma. */
  missingCurrencies: z.array(z.string()),
});

/**
 * Los importes de las estadísticas en la moneda de la colección, con el día y la fuente de
 * los tipos usados y cuánto vale 1 unidad de cada moneda convertida.
 */
export const convertedStatsSchema = z.object({
  currency: z.string(),
  ratesDate: z.string(),
  source: z.string(),
  rates: z.array(z.object({ currency: z.string(), rate: z.string() })),
  spent: convertedTotalSchema,
  customMoney: z.array(z.object({ key: z.string(), total: convertedTotalSchema })),
});
export type ConvertedStats = z.infer<typeof convertedStatsSchema>;

/** GET /collections/{collectionId}/stats. */
export const collectionStatsSchema = z.object({
  itemCount: z.number().int(),
  unitCount: z.number().int(),
  byStatus: z.array(countBySchema),
  byKind: z.array(countBySchema),
  byPlatform: z.array(countBySchema),
  byGrade: z.array(countBySchema),
  spent: z.array(moneyTotalSchema),
  customMoney: z.array(z.object({ key: z.string(), totals: z.array(moneyTotalSchema) })),
  addedByMonth: z.array(z.object({ month: z.string(), count: z.number().int() })),
  /** null mientras no haya tipos de cambio para la moneda de la colección. */
  converted: convertedStatsSchema.nullable(),
});
export type CollectionStats = z.infer<typeof collectionStatsSchema>;
