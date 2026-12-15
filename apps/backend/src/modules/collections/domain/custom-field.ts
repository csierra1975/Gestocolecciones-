import { ValidationError, type FieldIssue } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';

/** Tipos de dato de los campos personalizados (los mismos que valida el motor de tipos). */
export const CUSTOM_FIELD_TYPES = [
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
] as const;
export type CustomFieldType = (typeof CUSTOM_FIELD_TYPES)[number];

export const MAX_CUSTOM_FIELDS = 30;
export const MAX_CUSTOM_OPTIONS = 50;
export const LABEL_MAX = 60;
const TEXT_MAX = 300;
const LONG_TEXT_MAX = 10_000;
const KEY = /^cf_[a-z0-9]{8}$/;
const OPTION_VALUE = /^o_[a-z0-9]{8}$/;

export interface CustomFieldOption {
  /** Valor inmutable que se guarda en los ítems; la etiqueta se puede cambiar. */
  readonly value: string;
  readonly label: string;
}

export interface CustomFieldConstraints {
  readonly maxLength?: number;
  readonly min?: number;
  readonly max?: number;
  readonly integer?: boolean;
}

/**
 * Campo que una persona define en su colección (RF de campos personalizados). La clave y el
 * tipo de dato no cambian nunca: los valores de los ítems se guardan por clave.
 */
export interface CustomField {
  readonly key: string;
  readonly label: string;
  readonly dataType: CustomFieldType;
  readonly required: boolean;
  /** Se ve en las vistas públicas. Los de dinero nacen privados. */
  readonly public: boolean;
  readonly options?: readonly CustomFieldOption[];
  readonly constraints?: CustomFieldConstraints;
}

/** Visibilidad por defecto de un campo nuevo: privado si es dinero, público si no. */
export const defaultFieldPublic = (dataType: string): boolean => dataType !== 'money';

/** Campo tal como llega para guardarse: sin clave si es nuevo, opciones nuevas sin valor. */
export interface CustomFieldInput {
  readonly key?: string;
  readonly label: string;
  readonly dataType: string;
  readonly required?: boolean;
  readonly public?: boolean;
  readonly options?: readonly { readonly value?: string; readonly label: string }[];
  readonly constraints?: CustomFieldConstraints;
}

/** Genera claves aleatorias (`cf_…`, `o_…`); se inyecta para poder fijarlas en los tests. */
export type KeyGenerator = (prefix: 'cf' | 'o') => string;

const isType = (value: string): value is CustomFieldType =>
  (CUSTOM_FIELD_TYPES as readonly string[]).includes(value);

const NEEDS_OPTIONS: readonly CustomFieldType[] = ['select', 'multiselect'];

/**
 * Valida la lista completa de campos de una colección frente a la actual: los existentes se
 * reconocen por su clave (no pueden cambiar de tipo) y los nuevos reciben una clave nueva.
 * Las incidencias llevan la ruta `customFields.<índice>.<campo>`.
 */
export function defineCustomFields(
  inputs: readonly CustomFieldInput[],
  current: readonly CustomField[],
  nextKey: KeyGenerator,
): Result<CustomField[], ValidationError> {
  const issues: FieldIssue[] = [];
  if (inputs.length > MAX_CUSTOM_FIELDS) {
    return err(new ValidationError([{ path: 'customFields', code: 'too_many_fields' }]));
  }
  const byKey = new Map(current.map((field) => [field.key, field]));
  const seenKeys = new Set<string>();
  const seenLabels = new Set<string>();
  const fields: CustomField[] = [];

  inputs.forEach((input, index) => {
    const at = (field: string) => `customFields.${String(index)}.${field}`;
    const label = input.label.trim();
    if (label.length === 0) issues.push({ path: at('label'), code: 'required' });
    else if (label.length > LABEL_MAX) issues.push({ path: at('label'), code: 'too_long' });
    const normalized = label.toLocaleLowerCase();
    if (label && seenLabels.has(normalized)) {
      issues.push({ path: at('label'), code: 'duplicate_label' });
    }
    seenLabels.add(normalized);

    if (!isType(input.dataType)) {
      issues.push({ path: at('dataType'), code: 'invalid_data_type' });
      return;
    }
    const dataType = input.dataType;
    let key: string;
    if (input.key !== undefined) {
      const existing = byKey.get(input.key);
      if (!existing || seenKeys.has(input.key)) {
        issues.push({ path: at('key'), code: 'unknown_field' });
        return;
      }
      if (existing.dataType !== dataType) {
        issues.push({ path: at('dataType'), code: 'data_type_change' });
        return;
      }
      key = input.key;
    } else {
      key = nextKey('cf');
    }
    if (!KEY.test(key)) throw new Error('Clave de campo generada no válida');
    seenKeys.add(key);

    const options = parseOptions(input, dataType, byKey.get(key), nextKey, at, issues);
    const constraints = parseConstraints(input.constraints, dataType, at, issues);
    fields.push({
      key,
      label,
      dataType,
      required: input.required ?? false,
      public: input.public ?? byKey.get(key)?.public ?? defaultFieldPublic(dataType),
      ...(options ? { options } : {}),
      ...(constraints ? { constraints } : {}),
    });
  });

  return issues.length > 0 ? err(new ValidationError(issues)) : ok(fields);
}

function parseOptions(
  input: CustomFieldInput,
  dataType: CustomFieldType,
  existing: CustomField | undefined,
  nextKey: KeyGenerator,
  at: (field: string) => string,
  issues: FieldIssue[],
): CustomFieldOption[] | undefined {
  if (!NEEDS_OPTIONS.includes(dataType)) {
    if (input.options?.length) issues.push({ path: at('options'), code: 'unexpected_options' });
    return undefined;
  }
  const options = input.options ?? [];
  if (options.length === 0) {
    issues.push({ path: at('options'), code: 'required' });
    return undefined;
  }
  if (options.length > MAX_CUSTOM_OPTIONS) {
    issues.push({ path: at('options'), code: 'too_many_options' });
    return undefined;
  }
  const known = new Set(existing?.options?.map((option) => option.value));
  const labels = new Set<string>();
  const values = new Set<string>();
  return options.map((option, index) => {
    const label = option.label.trim();
    const path = at(`options.${String(index)}`);
    if (label.length === 0) issues.push({ path, code: 'required' });
    else if (label.length > LABEL_MAX) issues.push({ path, code: 'too_long' });
    if (labels.has(label.toLocaleLowerCase())) issues.push({ path, code: 'duplicate_label' });
    labels.add(label.toLocaleLowerCase());
    let value = option.value;
    if (value === undefined) value = nextKey('o');
    else if (!known.has(value) || values.has(value)) issues.push({ path, code: 'unknown_option' });
    if (!OPTION_VALUE.test(value)) throw new Error('Valor de opción generado no válido');
    values.add(value);
    return { value, label };
  });
}

function parseConstraints(
  input: CustomFieldConstraints | undefined,
  dataType: CustomFieldType,
  at: (field: string) => string,
  issues: FieldIssue[],
): CustomFieldConstraints | undefined {
  if (!input) return undefined;
  const path = at('constraints');
  if (dataType === 'text' || dataType === 'longText') {
    const limit = dataType === 'text' ? TEXT_MAX : LONG_TEXT_MAX;
    const { maxLength } = input;
    if (maxLength === undefined) return undefined;
    if (!Number.isInteger(maxLength) || maxLength < 1 || maxLength > limit) {
      issues.push({ path, code: 'invalid_constraints' });
      return undefined;
    }
    return { maxLength };
  }
  if (dataType === 'number') {
    const { min, max, integer } = input;
    const finite = (n: number | undefined) => n === undefined || Number.isFinite(n);
    if (!finite(min) || !finite(max) || (min !== undefined && max !== undefined && min > max)) {
      issues.push({ path, code: 'invalid_constraints' });
      return undefined;
    }
    const result = {
      ...(min !== undefined ? { min } : {}),
      ...(max !== undefined ? { max } : {}),
      ...(integer ? { integer: true } : {}),
    };
    return Object.keys(result).length > 0 ? result : undefined;
  }
  return undefined;
}
