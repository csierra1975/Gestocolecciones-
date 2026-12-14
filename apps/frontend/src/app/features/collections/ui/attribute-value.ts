import type { FieldDefinition } from '@gestocolecciones/contracts';
import { formatMoney, type MinorMoney } from '../../../shared/format/money';

/** Cómo se muestra un valor en la ficha: claves que traducir, enlace o texto tal cual. */
export interface DisplayValue {
  readonly keys?: readonly string[];
  readonly href?: string;
  readonly text?: string;
}

export interface DisplayContext {
  readonly locale: string;
  readonly platformNames: ReadonlyMap<string, string>;
}

const asText = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
    ? String(value)
    : JSON.stringify(value);

const optionKey = (field: FieldDefinition, value: unknown): string =>
  field.options?.find((o) => o.value === value)?.labelKey ?? asText(value);

const formatDate = (value: string, locale: string): string =>
  new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value));

/** Valor de un campo específico preparado para la ficha, o null si está vacío. */
export function displayValue(
  field: FieldDefinition,
  value: unknown,
  context: DisplayContext,
): DisplayValue | null {
  if (value === null || value === undefined || value === '') return null;
  switch (field.dataType) {
    case 'select':
      return { keys: [optionKey(field, value)] };
    case 'multiselect':
      return Array.isArray(value) && value.length > 0
        ? { keys: value.map((v) => optionKey(field, v)) }
        : null;
    case 'boolean':
      return { keys: [value === true ? 'common.yes' : 'common.no'] };
    case 'platform':
      return { text: context.platformNames.get(asText(value)) ?? asText(value) };
    case 'money':
      return { text: formatMoney(value as MinorMoney, context.locale) };
    case 'date':
      return { text: formatDate(asText(value), context.locale) };
    case 'number':
      return typeof value === 'number'
        ? { text: new Intl.NumberFormat(context.locale).format(value) }
        : null;
    case 'rating':
      return { text: `${asText(value)} / 5` };
    case 'textList':
      return Array.isArray(value) && value.length > 0
        ? { text: value.map(asText).join(', ') }
        : null;
    case 'url':
      return /^https?:\/\//i.test(asText(value))
        ? { href: asText(value) }
        : { text: asText(value) };
    default:
      return { text: asText(value) };
  }
}
