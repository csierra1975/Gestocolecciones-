import { normalizeText } from './text-normalization.js';
import type { PlatformMatcher } from './platform-matcher.js';

/** Tipos de dato de los campos que se pueden leer de una celda. */
export type CellDataType =
  | 'text'
  | 'longText'
  | 'number'
  | 'money'
  | 'date'
  | 'boolean'
  | 'select'
  | 'multiselect'
  | 'url'
  | 'rating'
  | 'platform'
  | 'textList';

export interface ColumnField {
  readonly key: string;
  readonly dataType: CellDataType;
  /** Opciones de select y multiselect: valor y, en los campos propios, su etiqueta. */
  readonly options?: readonly { readonly value: string; readonly label?: string }[];
}

/** Campo específico del tipo (atributo), con las clases de ítem que lo tienen. */
export interface AttributeColumn extends ColumnField {
  readonly kinds: readonly string[];
}

/**
 * Columnas que entiende una importación en una colección concreta: las base, los campos del
 * tipo y los propios de la colección. La exportación usa el mismo esquema (viaje de ida y
 * vuelta).
 */
export interface ImportSchema {
  readonly kinds: readonly string[];
  readonly defaultKind: string;
  /** Valores por defecto por clase cuando la celda está vacía (p. ej. formato físico). */
  readonly defaults: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  readonly attributes: readonly AttributeColumn[];
  readonly customFields: readonly (ColumnField & { readonly label: string })[];
  readonly currency: string;
  /** Valores admitidos en `status` y `condition`. */
  readonly statuses: readonly string[];
  readonly conditionGrades: readonly string[];
  readonly platforms: PlatformMatcher;
}

/** Columnas base, en el orden de la plantilla y de la exportación. */
export const BASE_COLUMNS = [
  'title',
  'barcode',
  'platform',
  'kind',
  'status',
  'quantity',
  'condition',
  'acquired_at',
  'purchase_price',
  'purchase_currency',
  'purchase_place',
  'description',
  'tags',
] as const;
export type BaseColumn = (typeof BASE_COLUMNS)[number];

/** Nombres alternativos de las columnas base (cabeceras normalizadas). */
export const COLUMN_ALIASES: Readonly<Record<string, BaseColumn>> = {
  titulo: 'title',
  nombre: 'title',
  name: 'title',
  codigo_de_barras: 'barcode',
  codigo_barras: 'barcode',
  ean: 'barcode',
  upc: 'barcode',
  plataforma: 'platform',
  sistema: 'platform',
  clase: 'kind',
  type: 'kind',
  estado: 'status',
  cantidad: 'quantity',
  unidades: 'quantity',
  conservacion: 'condition',
  grade: 'condition',
  fecha_de_compra: 'acquired_at',
  fecha_compra: 'acquired_at',
  precio: 'purchase_price',
  precio_de_compra: 'purchase_price',
  price: 'purchase_price',
  moneda: 'purchase_currency',
  currency: 'purchase_currency',
  lugar_de_compra: 'purchase_place',
  tienda: 'purchase_place',
  descripcion: 'description',
  notas: 'description',
  notes: 'description',
  etiquetas: 'tags',
};

/** Prefijo de las columnas de campos propios: `cf.<clave>` (o `cf.<etiqueta>`). */
export const CUSTOM_COLUMN_PREFIX = 'cf.';

/**
 * Cabeceras de la plantilla y de la exportación: las base, los campos del tipo (sin la
 * plataforma ni el código, que ya son base) y los propios como `cf.<etiqueta>` (o
 * `cf.<clave>` si dos etiquetas se confunden).
 */
export function columnsOf(schema: ImportSchema): string[] {
  const attributeColumns = schema.attributes
    .map((field) => field.key)
    .filter((key) => key !== 'platform' && key !== 'barcode');
  const labels = schema.customFields.map((field) => normalizeText(field.label));
  const customColumns = schema.customFields.map((field, index) => {
    const label = labels[index] ?? '';
    const unique = label.length > 0 && labels.indexOf(label) === labels.lastIndexOf(label);
    return `${CUSTOM_COLUMN_PREFIX}${unique ? field.label : field.key}`;
  });
  return [...BASE_COLUMNS, ...new Set(attributeColumns), ...customColumns];
}
