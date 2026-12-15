import type { ConditionReport, FieldDefinition } from '@gestocolecciones/contracts';
import { formatMoney, type MinorMoney } from './money';

/** Cómo se muestra un valor en la ficha: claves que traducir, enlace o texto tal cual. */
export interface DisplayValue {
  readonly keys?: readonly string[];
  readonly href?: string;
  readonly text?: string;
}

export interface DetailRow {
  readonly labelKey: string;
  readonly value: DisplayValue;
  /** La etiqueta es texto de la persona (campo propio), no una clave de traducción. */
  readonly literal?: boolean;
}

export interface DetailSection {
  readonly titleKey: string;
  readonly rows: readonly DetailRow[];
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

const keys = (...values: string[]): DisplayValue => ({ keys: values });

/** Filas del estado de conservación; `componentLabels` traduce componentes y defectos. */
export function conditionRows(
  condition: ConditionReport | null,
  componentLabels: ReadonlyMap<string, string>,
): DetailRow[] {
  if (!condition) return [];
  const label = (value: string): string => componentLabels.get(value) ?? value;
  return [
    { labelKey: 'items.condition.grade', value: keys(`items.grades.${condition.grade}`) },
    ...(condition.seal
      ? [{ labelKey: 'items.condition.seal', value: keys(`items.seals.${condition.seal}`) }]
      : []),
    ...(condition.components ?? []).map(({ component, grade }) => ({
      labelKey: label(component),
      value: keys(`items.grades.${grade}`),
    })),
    ...(condition.defects && condition.defects.length > 0
      ? [
          {
            labelKey: 'items.condition.defects',
            value: keys(...condition.defects.map(({ defect }) => label(defect))),
          },
        ]
      : []),
    ...(condition.professionalGrading
      ? [
          {
            labelKey: 'items.condition.professionalGrading',
            value: {
              text: `${condition.professionalGrading.company} ${condition.professionalGrading.grade}`,
            },
          },
        ]
      : []),
    ...(condition.notes
      ? [{ labelKey: 'items.condition.notes', value: { text: condition.notes } }]
      : []),
  ];
}
