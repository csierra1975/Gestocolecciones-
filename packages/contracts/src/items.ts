import * as z from 'zod';

export const conditionGradeSchema = z.enum([
  'sealed',
  'like_new',
  'very_good',
  'good',
  'fair',
  'poor',
  'for_parts',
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

export const itemSourceSchema = z.enum(['manual', 'igdb', 'rawg']);
export type ItemSource = z.infer<typeof itemSourceSchema>;

// Límites de transporte; las reglas de negocio las aplica el backend con códigos por campo.
const title = z.string().max(400);
const description = z.string().max(20_000);
const tags = z.array(z.string().max(100)).max(50);
const purchasePlace = z.string().max(400);
const acquiredAt = z.string().max(10);

/** POST /collections/{collectionId}/items: alta manual. */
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
});
export type CreateItemRequest = z.infer<typeof createItemRequestSchema>;

/**
 * PATCH /collections/{collectionId}/items/{itemId} con JSON Merge Patch: una clave ausente no
 * cambia y `null` borra (también dentro de `attributes`). La clase no se puede cambiar.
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
  platformId: z.uuid().nullable(),
  catalogEntryId: z.uuid().nullable(),
  source: itemSourceSchema,
  version: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Item = z.infer<typeof itemSchema>;
