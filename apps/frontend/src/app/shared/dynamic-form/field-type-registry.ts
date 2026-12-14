import { InjectionToken } from '@angular/core';
import type { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import type { FieldDataType, FieldDefinition } from '@gestocolecciones/contracts';
import { maxLength, required } from '../forms/validators';
import {
  BooleanFieldComponent,
  MultiSelectFieldComponent,
  PlatformFieldComponent,
  SelectFieldComponent,
} from './fields/choice-fields';
import {
  MoneyFieldComponent,
  NumberFieldComponent,
  RatingFieldComponent,
} from './fields/number-fields';
import {
  DateFieldComponent,
  LongTextFieldComponent,
  TextFieldComponent,
  TextListFieldComponent,
  UrlFieldComponent,
} from './fields/text-fields';
import type { DynamicFormLookups, FieldTypeStrategy } from './field-type';

/** Mismos límites por defecto que el backend (FieldTypeStrategy de type-system). */
const DEFAULT_TEXT_MAX = 300;
const DEFAULT_LONG_TEXT_MAX = 10_000;
const DEFAULT_LIST_MAX = 50;

const requiredIf = (field: FieldDefinition): ValidatorFn[] => (field.required ? [required] : []);

const nonEmptyList: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  Array.isArray(control.value) && control.value.length > 0 ? null : { required: true };

const integer: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  typeof control.value === 'number' && !Number.isInteger(control.value) ? { integer: true } : null;

const range =
  (min: number | undefined, max: number | undefined): ValidatorFn =>
  (control: AbstractControl): ValidationErrors | null => {
    const value: unknown = control.value;
    if (typeof value !== 'number') return null;
    if (min !== undefined && value < min) return { min: { min } };
    if (max !== undefined && value > max) return { max: { max } };
    return null;
  };

const httpUrl: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value: unknown = control.value;
  return typeof value === 'string' && value.trim() && !/^https?:\/\/\S+$/i.test(value.trim())
    ? { url: true }
    : null;
};

const lines = (value: unknown): string[] =>
  typeof value === 'string'
    ? value
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
    : [];

const maxLines =
  (max: number): ValidatorFn =>
  (control: AbstractControl): ValidationErrors | null =>
    lines(control.value).length > max ? { maxItems: { max } } : null;

/** Texto: el control guarda '' si no hay valor; vacío se omite. */
const asText = (value: unknown): string => (typeof value === 'string' ? value : '');
const fromText = (value: unknown): string | undefined => {
  const text = typeof value === 'string' ? value.trim() : '';
  return text || undefined;
};
const orNull = (value: unknown): unknown => value ?? null;
const nullToUndefined = (value: unknown): unknown => value ?? undefined;

const fractionDigits = (currency: string): number =>
  new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
    .maximumFractionDigits ?? 2;

const textStrategy = (
  dataType: FieldDataType,
  component: FieldTypeStrategy['component'],
  defaultMax: number,
  extra: ValidatorFn[] = [],
): FieldTypeStrategy => ({
  dataType,
  component,
  validators: (field) => [
    ...requiredIf(field),
    maxLength(field.constraints?.maxLength ?? defaultMax),
    ...extra,
  ],
  toFormValue: asText,
  fromFormValue: fromText,
});

export const DEFAULT_FIELD_TYPES: readonly FieldTypeStrategy[] = [
  textStrategy('text', TextFieldComponent, DEFAULT_TEXT_MAX),
  textStrategy('longText', LongTextFieldComponent, DEFAULT_LONG_TEXT_MAX),
  textStrategy('url', UrlFieldComponent, 2048, [httpUrl]),
  {
    dataType: 'date',
    component: DateFieldComponent,
    validators: requiredIf,
    toFormValue: asText,
    fromFormValue: fromText,
  },
  {
    dataType: 'number',
    component: NumberFieldComponent,
    validators: (field) => [
      ...requiredIf(field),
      range(field.constraints?.min, field.constraints?.max),
      ...(field.constraints?.integer ? [integer] : []),
    ],
    toFormValue: orNull,
    fromFormValue: nullToUndefined,
  },
  {
    dataType: 'rating',
    component: RatingFieldComponent,
    validators: (field) => [...requiredIf(field), range(1, 5)],
    // p-rating usa 0 o null para «sin valorar».
    toFormValue: orNull,
    fromFormValue: (value) => (typeof value === 'number' && value > 0 ? value : undefined),
  },
  {
    dataType: 'money',
    component: MoneyFieldComponent,
    validators: (field) => [...requiredIf(field), range(0, undefined)],
    toFormValue: (value) => {
      if (typeof value !== 'object' || value === null) return null;
      const { amountMinor, currency } = value as { amountMinor: number; currency: string };
      return amountMinor / 10 ** fractionDigits(currency);
    },
    fromFormValue: (value, lookups: DynamicFormLookups) =>
      typeof value === 'number'
        ? {
            amountMinor: Math.round(value * 10 ** fractionDigits(lookups.currency)),
            currency: lookups.currency,
          }
        : undefined,
  },
  {
    dataType: 'boolean',
    component: BooleanFieldComponent,
    validators: requiredIf,
    toFormValue: (value) => (typeof value === 'boolean' ? value : null),
    fromFormValue: (value) => (typeof value === 'boolean' ? value : undefined),
  },
  {
    dataType: 'select',
    component: SelectFieldComponent,
    validators: requiredIf,
    toFormValue: orNull,
    fromFormValue: nullToUndefined,
  },
  {
    dataType: 'platform',
    component: PlatformFieldComponent,
    validators: requiredIf,
    toFormValue: orNull,
    fromFormValue: nullToUndefined,
  },
  {
    dataType: 'multiselect',
    component: MultiSelectFieldComponent,
    validators: (field) => (field.required ? [nonEmptyList] : []),
    toFormValue: (value) => (Array.isArray(value) ? [...(value as unknown[])] : []),
    fromFormValue: (value) => (Array.isArray(value) && value.length > 0 ? value : undefined),
  },
  {
    dataType: 'textList',
    component: TextListFieldComponent,
    validators: (field) => [
      ...requiredIf(field),
      maxLines(field.constraints?.maxItems ?? DEFAULT_LIST_MAX),
    ],
    toFormValue: (value) => (Array.isArray(value) ? value.join('\n') : ''),
    fromFormValue: (value) => {
      const items = lines(value);
      return items.length > 0 ? items : undefined;
    },
  },
];

/** Registro de estrategias por tipo de dato. */
export class FieldTypeRegistry {
  private readonly strategies = new Map<FieldDataType, FieldTypeStrategy>();

  constructor(strategies: readonly FieldTypeStrategy[] = DEFAULT_FIELD_TYPES) {
    for (const strategy of strategies) this.register(strategy);
  }

  register(strategy: FieldTypeStrategy): this {
    this.strategies.set(strategy.dataType, strategy);
    return this;
  }

  get(dataType: FieldDataType): FieldTypeStrategy {
    const strategy = this.strategies.get(dataType);
    if (!strategy) {
      // Error de programación: el backend publica un tipo de dato sin componente registrado.
      throw new Error(`Tipo de dato sin componente: ${dataType}`);
    }
    return strategy;
  }
}

export const FIELD_TYPE_REGISTRY = new InjectionToken<FieldTypeRegistry>('FieldTypeRegistry', {
  providedIn: 'root',
  factory: () => new FieldTypeRegistry(),
});
