import * as z from 'zod';

/** Tipos de dato de los campos; el frontend elige el control del formulario según el tipo. */
export const fieldDataTypeSchema = z.enum([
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
  'platform',
  'textList',
]);
export type FieldDataType = z.infer<typeof fieldDataTypeSchema>;

export const fieldOptionSchema = z.object({ value: z.string(), labelKey: z.string() });
export type FieldOption = z.infer<typeof fieldOptionSchema>;

export const fieldConstraintsSchema = z.object({
  minLength: z.number().int().optional(),
  maxLength: z.number().int().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  integer: z.boolean().optional(),
  maxItems: z.number().int().optional(),
});
export type FieldConstraints = z.infer<typeof fieldConstraintsSchema>;

/** Definición de un campo. `labelKey` es una clave de traducción del frontend. */
export const fieldDefinitionSchema = z.object({
  key: z.string(),
  labelKey: z.string(),
  dataType: fieldDataTypeSchema,
  required: z.boolean(),
  options: z.array(fieldOptionSchema).optional(),
  constraints: fieldConstraintsSchema.optional(),
  /** Dato sensible (números de serie): nunca sale en las vistas públicas. */
  private: z.boolean().optional(),
});
export type FieldDefinition = z.infer<typeof fieldDefinitionSchema>;

/** Componentes y defectos que se valoran en el estado de conservación de una clase. */
export const conditionCatalogSchema = z.object({
  components: z.array(fieldOptionSchema),
  defects: z.array(fieldOptionSchema),
});
export type ConditionCatalog = z.infer<typeof conditionCatalogSchema>;

export const itemKindDefinitionSchema = z.object({
  kind: z.string(),
  labelKey: z.string(),
  condition: conditionCatalogSchema,
  fields: z.array(fieldDefinitionSchema),
});
export type ItemKindDefinition = z.infer<typeof itemKindDefinitionSchema>;

/** GET /collection-types/{typeId}: un tipo de colección con sus clases y campos. */
export const collectionTypeSchema = z.object({
  id: z.string(),
  version: z.number().int(),
  labelKey: z.string(),
  kinds: z.array(itemKindDefinitionSchema),
  /** Campos personalizados sugeridos para las colecciones de este tipo. */
  customFieldTemplates: z.array(fieldDefinitionSchema),
});
export type CollectionType = z.infer<typeof collectionTypeSchema>;

/** GET /collection-types. */
export const collectionTypeListSchema = z.object({ items: z.array(collectionTypeSchema) });
export type CollectionTypeList = z.infer<typeof collectionTypeListSchema>;
