import {
  conditionGradeSchema,
  itemStatusSchema,
  sealTypeSchema,
  type ConditionReport,
  type FieldDefinition,
  type ItemKindDefinition,
} from '@gestocolecciones/contracts';
import type { AbstractControl, ValidatorFn } from '@angular/forms';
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
const CONDITION_GRADES = conditionGradeSchema.options;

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

const GRADING_FIELDS: readonly FieldDefinition[] = [
  {
    key: 'gradingCompany',
    labelKey: 'items.condition.gradingCompany',
    dataType: 'text',
    required: false,
    constraints: { maxLength: 100 },
  },
  {
    key: 'gradingGrade',
    labelKey: 'items.condition.gradingGrade',
    dataType: 'text',
    required: false,
    constraints: { maxLength: 100 },
  },
];

/**
 * Estado de conservación de una clase, con su escala: nota general, precinto (si la escala lo
 * tiene), componentes, defectos y gradación profesional (si la clase la admite).
 */
export function conditionFields(kind: ItemKindDefinition): FieldDefinition[] {
  const { grades, professionalGrading } = kind.condition;
  const componentGrades = [...grades, 'missing'].map(option('items.grades'));
  return [
    {
      key: 'grade',
      labelKey: 'items.condition.grade',
      dataType: 'select',
      required: false,
      options: grades.map(option('items.grades')),
    },
    ...(grades.includes('sealed')
      ? [
          {
            key: 'seal',
            labelKey: 'items.condition.seal',
            dataType: 'select' as const,
            required: false,
            options: sealTypeSchema.options.map(option('items.seals')),
          },
        ]
      : []),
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
    ...(professionalGrading ? GRADING_FIELDS : []),
    {
      key: 'notes',
      labelKey: 'items.condition.notes',
      dataType: 'longText',
      required: false,
      constraints: { maxLength: 2000 },
    },
  ];
}

const textOf = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

const requiredWith =
  (...keys: readonly string[]): ValidatorFn =>
  (control: AbstractControl<unknown>) =>
    textOf(control.value) === '' && keys.some((key) => textOf(control.parent?.get(key)?.value))
      ? { required: true }
      : null;

/**
 * La gradación va completa y con la nota general, que es la que lleva el informe: sin esto, lo
 * escrito se perdería al guardar sin avisar. Las reglas miran otros campos del bloque, así que
 * se vuelven a comprobar con `recheckGrading` antes de enviar.
 */
export function requireCompleteGrading(form: AbstractControl): void {
  form.get('grade')?.addValidators(requiredWith('gradingCompany', 'gradingGrade'));
  form.get('gradingCompany')?.addValidators(requiredWith('gradingGrade'));
  form.get('gradingGrade')?.addValidators(requiredWith('gradingCompany'));
}

export function recheckGrading(form: AbstractControl): void {
  for (const key of ['grade', 'gradingCompany', 'gradingGrade']) {
    form.get(key)?.updateValueAndValidity();
  }
}

export function conditionToForm(condition: Item['condition']): Record<string, unknown> {
  if (!condition) return {};
  return {
    grade: condition.grade,
    seal: condition.seal,
    defects: condition.defects?.map(({ defect }) => defect),
    notes: condition.notes,
    gradingCompany: condition.professionalGrading?.company,
    gradingGrade: condition.professionalGrading?.grade,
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
 * Conserva el componente de los defectos que ya lo tenían y la gradación profesional de las
 * clases cuyo formulario no la pide.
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
  const company = textOf(value['gradingCompany']);
  const gradingGrade = textOf(value['gradingGrade']);
  const grading =
    'gradingCompany' in value
      ? company && gradingGrade
        ? { company, grade: gradingGrade }
        : undefined
      : previous?.professionalGrading;
  const notes = typeof value['notes'] === 'string' ? value['notes'] : undefined;
  return {
    grade,
    ...(seal && grade === 'sealed' ? { seal } : {}),
    ...(components.length > 0 ? { components } : {}),
    ...(defects.length > 0 ? { defects } : {}),
    ...(grading ? { professionalGrading: grading } : {}),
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
