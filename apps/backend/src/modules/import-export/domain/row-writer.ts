import { fractionDigits } from './cell-values.js';
import { columnsOf, type ColumnField, type ImportSchema } from './import-schema.js';

/** Ítem tal como se exporta: sus datos, sin identificadores internos salvo la plataforma. */
export interface ExportItem {
  readonly kind: string;
  readonly title: string;
  readonly platformId: string | null;
  readonly status: string;
  readonly quantity: number;
  readonly conditionGrade: string | null;
  readonly acquiredAt: string | null;
  readonly purchasePrice: Money | null;
  readonly purchasePlace: string | null;
  readonly description: string | null;
  readonly tags: readonly string[];
  readonly attributes: Readonly<Record<string, unknown>>;
  readonly customValues: Readonly<Record<string, unknown>>;
}

interface Money {
  readonly amountMinor: number;
  readonly currency: string;
}

type CellWriter = (item: ExportItem) => string;

/**
 * Escritura de filas para la exportación CSV: las mismas columnas y formatos que entiende la
 * importación, para que un fichero exportado se pueda volver a importar (ADR 033).
 */
export class RowWriter {
  readonly header: readonly string[];
  private readonly writers: readonly CellWriter[];

  constructor(private readonly schema: ImportSchema) {
    this.header = columnsOf(schema);
    const attributes = new Map(schema.attributes.map((field) => [field.key, field]));
    const base = new Map<string, CellWriter>(
      Object.entries({
        title: (item) => item.title,
        barcode: (item) => text(item.attributes['barcode']),
        platform: (item) =>
          item.platformId ? (schema.platforms.nameOf(item.platformId) ?? '') : '',
        kind: (item) => item.kind,
        status: (item) => item.status,
        quantity: (item) => String(item.quantity),
        condition: (item) => item.conditionGrade ?? '',
        acquired_at: (item) => item.acquiredAt ?? '',
        purchase_price: (item) => (item.purchasePrice ? amount(item.purchasePrice) : ''),
        purchase_currency: (item) => item.purchasePrice?.currency ?? '',
        purchase_place: (item) => item.purchasePlace ?? '',
        description: (item) => item.description ?? '',
        tags: (item: ExportItem) => item.tags.join('|'),
      } satisfies Record<string, CellWriter>),
    );
    const custom = schema.customFields;
    this.writers = this.header.map((column, index): CellWriter => {
      const baseWriter = base.get(column);
      if (baseWriter) return baseWriter;
      const attribute = attributes.get(column);
      if (attribute) return (item) => this.cell(attribute, item.attributes[column], false);
      // Las columnas propias van al final, en el orden de los campos.
      const field = custom[index - (this.header.length - custom.length)];
      return field ? (item) => this.cell(field, item.customValues[field.key], true) : () => '';
    });
  }

  write(item: ExportItem): string[] {
    return this.writers.map((writer) => escapeFormula(writer(item)));
  }

  private cell(field: ColumnField, value: unknown, byLabel: boolean): string {
    if (value === null || value === undefined) return '';
    switch (field.dataType) {
      case 'money':
        return isMoney(value) ? moneyCell(value, this.schema.currency) : '';
      case 'select':
        return optionText(field, value, byLabel);
      case 'multiselect':
        return Array.isArray(value)
          ? value.map((part) => optionText(field, part, byLabel)).join('|')
          : '';
      case 'textList':
        return Array.isArray(value) ? value.map(text).join('|') : '';
      default:
        return text(value);
    }
  }
}

function text(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function isMoney(value: unknown): value is Money {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Money).amountMinor === 'number' &&
    typeof (value as Money).currency === 'string'
  );
}

/** Importe con punto decimal y los decimales de su moneda: 1250 EUR → «12.50». */
function amount(money: Money): string {
  const digits = fractionDigits(money.currency);
  return (money.amountMinor / 10 ** digits).toFixed(digits);
}

/** En un campo de importe, la moneda solo se escribe si no es la de la colección. */
function moneyCell(money: Money, currency: string): string {
  return money.currency === currency ? amount(money) : `${amount(money)} ${money.currency}`;
}

/** Los campos propios se exportan con la etiqueta de la opción; los del tipo, con su valor. */
function optionText(field: ColumnField, value: unknown, byLabel: boolean): string {
  const raw = text(value);
  if (!byLabel) return raw;
  return field.options?.find((option) => option.value === raw)?.label ?? raw;
}

const FORMULA_STARTS = ['=', '+', '-', '@', '\t', '\r'];

/**
 * Evita la inyección de fórmulas al abrir el CSV en una hoja de cálculo: una celda que empieza
 * por `=`, `+`, `-`, `@`, tabulador o retorno lleva delante un apóstrofo. Los números
 * negativos se dejan como están.
 */
export function escapeFormula(cell: string): string {
  if (!FORMULA_STARTS.some((start) => cell.startsWith(start))) return cell;
  return isNumber(cell) ? cell : `'${cell}`;
}

/** Quita el apóstrofo que añade `escapeFormula`, para que el viaje de vuelta sea exacto. */
export function unescapeFormula(cell: string): string {
  return cell.startsWith("'") && FORMULA_STARTS.some((start) => cell.startsWith(start, 1))
    ? cell.slice(1)
    : cell;
}

const NUMBER = /^-?\d+(\.\d+)?$/;

function isNumber(cell: string): boolean {
  return NUMBER.test(cell);
}
