import * as z from 'zod';

// Límites de transporte; las reglas de negocio (recorte, vacío, moneda ISO 4217) las aplica
// el backend y responde con códigos por campo.
const name = z.string().max(200);
const description = z.string().max(4000);
const currency = z.string().length(3);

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
});
export type UpdateCollectionRequest = z.infer<typeof updateCollectionRequestSchema>;

export const collectionSchema = z.object({
  id: z.uuid(),
  typeId: z.string(),
  typeVersion: z.number().int(),
  name: z.string(),
  description: z.string().nullable(),
  currency: z.string(),
  version: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Collection = z.infer<typeof collectionSchema>;

/** GET /collections. */
export const collectionListSchema = z.object({ items: z.array(collectionSchema) });
export type CollectionList = z.infer<typeof collectionListSchema>;
