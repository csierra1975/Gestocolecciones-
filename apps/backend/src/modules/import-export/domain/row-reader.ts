import {
  parseBoolean,
  parseDate,
  parseDecimal,
  parseInteger,
  parseList,
  parseMoney,
} from './cell-values.js';
import {
  BASE_COLUMNS,
  COLUMN_ALIASES,
  CUSTOM_COLUMN_PREFIX,
  type AttributeColumn,
  type BaseColumn,
  type ColumnField,
  type ImportSchema,
} from './import-schema.js';
import type { RowIssue, RowValues } from './import-row.js';
import { unescapeFormula } from './row-writer.js';
import { normalizeHeader, normalizeText } from './text-normalization.js';

type ColumnTarget =
  | { readonly kind: 'base'; readonly column: BaseColumn }
  | { readonly kind: 'attribute'; readonly field: AttributeColumn }
  | { readonly kind: 'custom'; readonly field: ColumnField };

export interface ColumnPlan {
  readonly targets: readonly (ColumnTarget | null)[];
  /** Cabeceras que no corresponden a ninguna columna (se ignoran). */
  readonly ignored: readonly string[];
  /** Cabeceras repetidas (solo cuenta la primera). */
  readonly duplicated: readonly string[];
}

const BASE = new Set<string>(BASE_COLUMNS);

/** Decide a qué corresponde cada columna del fichero según su cabecera. */
export function planColumns(header: readonly string[], schema: ImportSchema): ColumnPlan {
  const attributes = new Map(schema.attributes.map((field) => [normalizeHeader(field.key), field]));
  const custom = new Map<string, ColumnField>();
  for (const field of schema.customFields) {
    custom.set(`${CUSTOM_COLUMN_PREFIX}${field.key}`, field);
    const byLabel = `${CUSTOM_COLUMN_PREFIX}${normalizeText(field.label)}`;
    if (!custom.has(byLabel)) custom.set(byLabel, field);
  }
  const seen = new Set<string>();
  const ignored: string[] = [];
  const duplicated: string[] = [];
  const targets = header.map((raw): ColumnTarget | null => {
    const name = normalizeHeader(raw);
    const target = resolve(name);
    if (!target) {
      if (raw.trim()) ignored.push(raw.trim());
      return null;
    }
    const id = target.kind === 'base' ? target.column : `${target.kind}:${target.field.key}`;
    if (seen.has(id)) {
      duplicated.push(raw.trim());
      return null;
    }
    seen.add(id);
    return target;
  });
  return { targets, ignored, duplicated };

  function resolve(name: string): ColumnTarget | null {
    if (name.startsWith(CUSTOM_COLUMN_PREFIX)) {
      const rest = name.slice(CUSTOM_COLUMN_PREFIX.length);
      const field =
        custom.get(`${CUSTOM_COLUMN_PREFIX}${rest}`) ??
        custom.get(`${CUSTOM_COLUMN_PREFIX}${normalizeText(rest)}`);
      return field ? { kind: 'custom', field } : null;
    }
    if (BASE.has(name)) return { kind: 'base', column: name as BaseColumn };
    const alias = COLUMN_ALIASES[name];
    if (alias) return { kind: 'base', column: alias };
    const field = attributes.get(name);
    return field ? { kind: 'attribute', field } : null;
  }
}

export interface ReadRow {
  readonly values: RowValues;
  readonly issues: readonly RowIssue[];
}

/** Lee una fila con el plan de columnas: valores ya convertidos y problemas por columna. */
export function readRow(
  record: readonly string[],
  plan: ColumnPlan,
  schema: ImportSchema,
): ReadRow {
  const issues: RowIssue[] = [];
  const base = new Map<BaseColumn, string>();
  const attributeCells: { field: AttributeColumn; text: string }[] = [];
  const customCells: { field: ColumnField; text: string }[] = [];
  plan.targets.forEach((target, index) => {
    const text = unescapeFormula((record[index] ?? '').trim());
    if (!target || text.length === 0) return;
    if (target.kind === 'base') base.set(target.column, text);
    else if (target.kind === 'attribute') attributeCells.push({ field: target.field, text });
    else customCells.push({ field: target.field, text });
  });

  const kindText = base.get('kind')?.toLowerCase();
  let kind = schema.defaultKind;
  if (kindText) {
    if (schema.kinds.includes(kindText)) kind = kindText;
    else issues.push({ path: 'kind', code: 'invalid_value' });
  }

  const platformText = base.get('platform') ?? null;
  const platformId = platformText ? schema.platforms.find(platformText) : null;
  if (platformText && !platformId) issues.push({ path: 'platform', code: 'unknown_platform' });

  // Los códigos se escriben con espacios o guiones a menudo: se guardan solo sus caracteres.
  const barcode = normalizeBarcode(base.get('barcode') ?? '') || null;
  const attributes: Record<string, unknown> = { ...(schema.defaults[kind] ?? {}) };
  if (platformId) attributes['platform'] = platformId;
  const barcodeField = schema.attributes.find((f) => f.key === 'barcode');
  if (barcode && barcodeField?.kinds.includes(kind)) attributes['barcode'] = barcode;
  for (const { field, text } of attributeCells) {
    if (!field.kinds.includes(kind)) continue;
    const value = cellValue(field, text, schema.currency, false);
    if (value === undefined) issues.push({ path: field.key, code: 'invalid_value' });
    else attributes[field.key] = value;
  }
  const customValues: Record<string, unknown> = {};
  for (const { field, text } of customCells) {
    const value = cellValue(field, text, schema.currency, true);
    if (value === undefined) issues.push({ path: `cf.${field.key}`, code: 'invalid_value' });
    else customValues[field.key] = value;
  }

  const values: RowValues = {
    title: base.get('title') ?? null,
    barcode,
    platformText,
    platformId,
    kind,
    attributes,
    customValues,
    ...readBaseDetails(base, schema, issues),
  };
  if (!values.title && !values.barcode) issues.push({ path: 'title', code: 'required' });
  return { values, issues };
}

function readBaseDetails(
  base: ReadonlyMap<BaseColumn, string>,
  schema: ImportSchema,
  issues: RowIssue[],
): Partial<RowValues> {
  const currency = schema.currency;
  const details: {
    -readonly [K in keyof RowValues]?: RowValues[K];
  } = {};
  const status = base.get('status')?.toLowerCase();
  if (status) {
    if (schema.statuses.includes(status)) details.status = status;
    else issues.push({ path: 'status', code: 'invalid_value' });
  }
  const quantity = base.get('quantity');
  if (quantity) {
    const value = parseInteger(quantity);
    if (value === undefined || value < 1) issues.push({ path: 'quantity', code: 'invalid_value' });
    else details.quantity = value;
  }
  const condition = base.get('condition')?.toLowerCase();
  if (condition) {
    if (schema.conditionGrades.includes(condition)) details.conditionGrade = condition;
    else issues.push({ path: 'condition', code: 'invalid_value' });
  }
  const acquiredAt = base.get('acquired_at');
  if (acquiredAt) {
    const value = parseDate(acquiredAt);
    if (value === undefined) issues.push({ path: 'acquired_at', code: 'invalid_value' });
    else details.acquiredAt = value;
  }
  const price = base.get('purchase_price');
  if (price) {
    const priceCurrency = base.get('purchase_currency')?.toUpperCase() ?? currency;
    const value = parseMoney(price, priceCurrency);
    if (value === undefined) issues.push({ path: 'purchase_price', code: 'invalid_value' });
    else details.purchasePrice = value;
  }
  const place = base.get('purchase_place');
  if (place) details.purchasePlace = place;
  const description = base.get('description');
  if (description) details.description = description;
  const tags = base.get('tags');
  if (tags) details.tags = parseList(tags);
  return details;
}

function cellValue(field: ColumnField, text: string, currency: string, byLabel: boolean): unknown {
  switch (field.dataType) {
    case 'number':
    case 'rating':
      return parseDecimal(text);
    case 'money':
      return parseMoney(text, currency);
    case 'date':
      return parseDate(text);
    case 'boolean':
      return parseBoolean(text);
    case 'select':
      return optionValue(field, text, byLabel);
    case 'multiselect': {
      const values = parseList(text).map((part) => optionValue(field, part, byLabel));
      return values.every((value) => value !== undefined) ? values : undefined;
    }
    case 'textList':
      return parseList(text);
    default:
      return text;
  }
}

function optionValue(field: ColumnField, text: string, byLabel: boolean): string | undefined {
  const wanted = normalizeText(text);
  const option = (field.options ?? []).find(
    (o) =>
      normalizeText(o.value) === wanted ||
      (byLabel && o.label !== undefined && normalizeText(o.label) === wanted),
  );
  return option?.value;
}

/** «8 711719 123456» o «8711719-123456» → «8711719123456». */
export function normalizeBarcode(text: string): string {
  return text.replaceAll(' ', '').replaceAll('-', '').replaceAll('\u00a0', '');
}
