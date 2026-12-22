import * as z from 'zod';
import { conditionGradeSchema } from './items.js';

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
  /** Cómo se muestra un número: un año va sin separador de miles; una duración, con su unidad. */
  numberFormat: z.enum(['year', 'minutes']).optional(),
});
export type FieldDefinition = z.infer<typeof fieldDefinitionSchema>;

/** Componentes y defectos que se valoran en el estado de conservación de una clase. */
export const conditionCatalogSchema = z.object({
  components: z.array(fieldOptionSchema),
  defects: z.array(fieldOptionSchema),
  /** Notas que admite la clase, de mejor a peor. */
  grades: z.array(conditionGradeSchema),
  /** Si se apunta la empresa y la nota de una gradación profesional (PSA, BGS...). */
  professionalGrading: z.boolean(),
});
export type ConditionCatalog = z.infer<typeof conditionCatalogSchema>;

export const itemKindDefinitionSchema = z.object({
  kind: z.string(),
  labelKey: z.string(),
  condition: conditionCatalogSchema,
  fields: z.array(fieldDefinitionSchema),
});
export type ItemKindDefinition = z.infer<typeof itemKindDefinitionSchema>;

/**
 * La obra de un tipo de colección (ADR 084): con esto la interfaz pinta el buscador y la ficha
 * sin conocer cada tipo.
 */
export const workDefinitionSchema = z.object({
  /** Clase de ítem que tiene ficha. */
  kind: z.string(),
  /** Datos propios de la ficha, en el orden en que se enseñan. */
  facts: z.array(fieldDefinitionSchema),
  /** Filtros del buscador, además del texto. */
  searchFilters: z.array(fieldDefinitionSchema),
  /** Formas de identificar la obra que ofrece el buscador, además de escribir. */
  identifyBy: z.array(z.enum(['barcode', 'photo', 'voice'])),
  /** Datos de la ficha por los que se puede agrupar la colección (`setName`, `authors`). */
  groupings: z.array(z.string()),
  /** Proporción de la portada (CSS `aspect-ratio`) y si se puede recortar para llenarla. */
  cover: z.object({ ratio: z.string(), crop: z.boolean() }),
});
export type WorkDefinition = z.infer<typeof workDefinitionSchema>;

/** GET /collection-types/{typeId}: un tipo de colección con sus clases y campos. */
export const collectionTypeSchema = z.object({
  id: z.string(),
  version: z.number().int(),
  labelKey: z.string(),
  kinds: z.array(itemKindDefinitionSchema),
  /** La obra, si el tipo tiene fichas de catálogo y alta asistida. */
  work: workDefinitionSchema.nullable(),
  /** Si se estima el valor de mercado de sus ítems (ADR 062). */
  marketEstimate: z.boolean(),
  /** Campos personalizados sugeridos para las colecciones de este tipo. */
  customFieldTemplates: z.array(fieldDefinitionSchema),
});
export type CollectionType = z.infer<typeof collectionTypeSchema>;

/** GET /collection-types. */
export const collectionTypeListSchema = z.object({ items: z.array(collectionTypeSchema) });
export type CollectionTypeList = z.infer<typeof collectionTypeListSchema>;
