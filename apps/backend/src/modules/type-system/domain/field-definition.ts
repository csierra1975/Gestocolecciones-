/**
 * Esquema declarativo de los campos de un tipo de colección. Es un dato, no una jerarquía de
 * clases: el validador y el formulario dinámico se construyen a partir de él.
 */
export const DATA_TYPES = [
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
] as const;

export type DataType = (typeof DATA_TYPES)[number];

/** Valor admitido por un campo select o multiselect. La etiqueta es una clave de traducción. */
export interface FieldOption {
  readonly value: string;
  readonly labelKey: string;
}

/** Restricciones opcionales; cada tipo de dato usa las que le corresponden. */
export interface FieldConstraints {
  readonly minLength?: number;
  readonly maxLength?: number;
  readonly min?: number;
  readonly max?: number;
  readonly integer?: boolean;
  readonly maxItems?: number;
}

export interface FieldDefinition {
  /** Clave inmutable en `attributes`. */
  readonly key: string;
  /** Clave de traducción de la etiqueta. */
  readonly labelKey: string;
  readonly dataType: DataType;
  readonly required: boolean;
  readonly options?: readonly FieldOption[];
  readonly constraints?: FieldConstraints;
  /** Se promueve a una columna indexada (por ejemplo, la plataforma). */
  readonly promoted?: boolean;
  /** Dato sensible (números de serie): nunca sale en las vistas públicas. */
  readonly private?: boolean;
  /** Cómo se muestra un número: año (sin separador de miles) o duración en minutos. */
  readonly numberFormat?: 'year' | 'minutes';
}

export const OPTION_TYPES: readonly DataType[] = ['select', 'multiselect'];

/**
 * Tipos de dato que una persona puede usar en sus campos personalizados. La plataforma y las
 * listas de texto son propias de las clases de ítem.
 */
export const CUSTOM_FIELD_DATA_TYPES = [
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
] as const satisfies readonly DataType[];

export type CustomFieldDataType = (typeof CUSTOM_FIELD_DATA_TYPES)[number];

export function isCustomFieldDataType(value: string): value is CustomFieldDataType {
  return (CUSTOM_FIELD_DATA_TYPES as readonly string[]).includes(value);
}
