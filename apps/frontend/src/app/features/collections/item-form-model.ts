import {
  conditionGradeSchema,
  itemStatusSchema,
  sealTypeSchema,
  type ConditionReport,
  type FieldDefinition,
  type ItemKindDefinition,
} from '@gestocolecciones/contracts';
import type { Collection } from '../../data-access/api/generated/models/collection';
import type { Item } from '../../data-access/api/generated/models/item';

/*
 * Los campos comunes de un ítem (datos generales, estado de conservación, compra y notas) se
 * describen con el mismo esquema que los específicos del tipo, así que todo el formulario se
 * pinta con app-dynamic-form y sus validaciones.
 */

const option = (prefix: string) => (value: string) => ({
  value,
  labelKey: `${prefix}.${value}`,
});

export const ITEM_STATUSES = itemStatusSchema.options;
export const CONDITION_GRADES = conditionGradeSchema.options;

export const GENERAL_FIELDS: readonly FieldDefinition[] = [
  {
    key: 'title',
    labelKey: 'items.fields.title',
    dataType: 'text',
    required: true,
    constraints: { maxLength: 300 },
  },
  {
    key: 'status',
    labelKey: 'items.fields.status',
    dataType: 'select',
    required: true,
    options: ITEM_STATUSES.map(option('items.status')),
  },
  {
    key: 'quantity',
    labelKey: 'items.fields.quantity',
    dataType: 'number',
    required: true,
    constraints: { min: 1, max: 9999, integer: true },
  },
];

export const PURCHASE_FIELDS: readonly FieldDefinition[] = [
  {
    key: 'purchasePrice',
    labelKey: 'items.fields.purchasePrice',
    dataType: 'money',
    required: false,
  },
  { key: 'acquiredAt', labelKey: 'items.fields.acquiredAt', dataType: 'date', required: false },
  {
    key: 'purchasePlace',
    labelKey: 'items.fields.purchasePlace',
    dataType: 'text',
    required: false,
    constraints: { maxLength: 200 },
  },
];

export const NOTES_FIELDS: readonly FieldDefinition[] = [
  {
    key: 'description',
    labelKey: 'items.fields.description',
    dataType: 'longText',
    required: false,
    constraints: { maxLength: 10_000 },
  },
  {
    key: 'tags',
    labelKey: 'items.fields.tags',
    dataType: 'textList',
    required: false,
    constraints: { maxItems: 20, maxLength: 50 },
  },
];

/** Ocultar el ítem cuando la colección se comparte (solo en el formulario). */
export const SHARING_FIELDS: readonly FieldDefinition[] = [
  { key: 'hidden', labelKey: 'items.fields.hidden', dataType: 'boolean', required: false },
];

/** Selector de clase en el alta: la clase decide qué campos específicos hay. */
export function kindField(kinds: readonly ItemKindDefinition[]): FieldDefinition {
  return {
    key: 'kind',
    labelKey: 'items.fields.kind',
    dataType: 'select',
    required: true,
    options: kinds.map(({ kind, labelKey }) => ({ value: kind, labelKey })),
  };
}

const COMPONENT_PREFIX = 'component_';

/** Estado de conservación de una clase: nota general, precinto, componentes y defectos. */
export function conditionFields(kind: ItemKindDefinition): FieldDefinition[] {
  const componentGrades = [...CONDITION_GRADES, 'missing'].map(option('items.grades'));
  return [
    {
      key: 'grade',
      labelKey: 'items.condition.grade',
      dataType: 'select',
      required: false,
      options: CONDITION_GRADES.map(option('items.grades')),
    },
    {
      key: 'seal',
      labelKey: 'items.condition.seal',
      dataType: 'select',
      required: false,
      options: sealTypeSchema.options.map(option('items.seals')),
    },
    ...kind.condition.components.map((component): FieldDefinition => ({
      key: `${COMPONENT_PREFIX}${component.value}`,
      labelKey: component.labelKey,
      dataType: 'select',
      required: false,
      options: componentGrades,
    })),
    {
      key: 'defects',
      labelKey: 'items.condition.defects',
      dataType: 'multiselect',
      required: false,
      options: kind.condition.defects,
    },
    {
      key: 'notes',
      labelKey: 'items.condition.notes',
      dataType: 'longText',
      required: false,
      constraints: { maxLength: 2000 },
    },
  ];
}

export function conditionToForm(condition: Item['condition']): Record<string, unknown> {
  if (!condition) return {};
  return {
    grade: condition.grade,
    seal: condition.seal,
    defects: condition.defects?.map(({ defect }) => defect),
    notes: condition.notes,
    ...Object.fromEntries(
      (condition.components ?? []).map(({ component, grade }) => [
        `${COMPONENT_PREFIX}${component}`,
        grade,
      ]),
    ),
  };
}

/**
 * Informe de conservación a partir del bloque del formulario; null si no hay nota general.
 * Conserva el componente de los defectos que ya lo tenían y la gradación profesional, que
 * esta pantalla no edita.
 */
export function conditionFromForm(
  value: Readonly<Record<string, unknown>>,
  previous: Item['condition'],
): ConditionReport | null {
  const grade = CONDITION_GRADES.find((g) => g === value['grade']);
  if (!grade) return null;
  const components = Object.entries(value).flatMap(([key, componentGrade]) =>
    key.startsWith(COMPONENT_PREFIX) && typeof componentGrade === 'string'
      ? [
          {
            component: key.slice(COMPONENT_PREFIX.length),
            grade: componentGrade as NonNullable<ConditionReport['components']>[number]['grade'],
          },
        ]
      : [],
  );
  const defects = (Array.isArray(value['defects']) ? (value['defects'] as string[]) : []).flatMap(
    (defect) => {
      const before = previous?.defects?.filter((d) => d.defect === defect) ?? [];
      return before.length > 0 ? before : [{ defect }];
    },
  );
  const seal = sealTypeSchema.options.find((s) => s === value['seal']);
  const notes = typeof value['notes'] === 'string' ? value['notes'] : undefined;
  return {
    grade,
    ...(seal && grade === 'sealed' ? { seal } : {}),
    ...(components.length > 0 ? { components } : {}),
    ...(defects.length > 0 ? { defects } : {}),
    ...(previous?.professionalGrading ? { professionalGrading: previous.professionalGrading } : {}),
    ...(notes ? { notes } : {}),
  };
}

/** Los valores de un ítem por clave, para construir los bloques comunes del formulario. */
export const itemValues = (item: Item): Readonly<Record<string, unknown>> =>
  Object.fromEntries(Object.entries(item));

/**
 * Campos propios de la colección con la forma del esquema del formulario dinámico. Sus
 * etiquetas son texto escrito por la persona, así que se pintan con `literalLabels`.
 */
export function customFieldDefinitions(collection: Collection | null): FieldDefinition[] {
  return (collection?.customFields ?? []).map((field) => ({
    key: field.key,
    labelKey: field.label,
    dataType: field.dataType,
    required: field.required,
    ...(field.options
      ? { options: field.options.map(({ value, label }) => ({ value, labelKey: label })) }
      : {}),
    ...(field.constraints ? { constraints: field.constraints } : {}),
  }));
}

/** Valores propios guardados que la colección sigue definiendo (los de campos borrados no). */
export function definedCustomValues(
  fields: readonly FieldDefinition[],
  values: Readonly<Record<string, unknown>> | undefined,
): Record<string, unknown> {
  const keys = new Set(fields.map((f) => f.key));
  return Object.fromEntries(Object.entries(values ?? {}).filter(([key]) => keys.has(key)));
}
