import * as z from 'zod';
import type { DataType, FieldDefinition } from '../domain/field-definition.js';

/**
 * Estrategia de un tipo de dato: sabe construir el validador de un campo de ese tipo.
 * Añadir un tipo de dato es añadir una estrategia y registrarla, sin `switch`.
 */
export interface FieldTypeStrategy {
  readonly dataType: DataType;
  schema(field: FieldDefinition): z.ZodType;
}

const DEFAULT_TEXT_MAX = 300;
const DEFAULT_LONG_TEXT_MAX = 10_000;
const DEFAULT_LIST_MAX = 50;
const URL_MAX = 2048;

const text = (field: FieldDefinition, defaultMax: number): z.ZodType =>
  z
    .string()
    .trim()
    .min(field.constraints?.minLength ?? 1)
    .max(field.constraints?.maxLength ?? defaultMax);

const optionValues = (field: FieldDefinition): [string, ...string[]] => {
  const [first, ...rest] = (field.options ?? []).map((option) => option.value);
  if (first === undefined) {
    throw new Error(`El campo ${field.key} no tiene opciones`);
  }
  return [first, ...rest];
};

const unique = (values: readonly unknown[]): boolean => new Set(values).size === values.length;

const strategy = (
  dataType: DataType,
  schema: (field: FieldDefinition) => z.ZodType,
): FieldTypeStrategy => ({ dataType, schema });

export const DEFAULT_FIELD_TYPE_STRATEGIES: readonly FieldTypeStrategy[] = [
  strategy('text', (field) => text(field, DEFAULT_TEXT_MAX)),
  strategy('longText', (field) => text(field, DEFAULT_LONG_TEXT_MAX)),
  strategy('number', (field) => {
    let schema = z.number();
    if (field.constraints?.integer) schema = schema.int();
    if (field.constraints?.min !== undefined) schema = schema.min(field.constraints.min);
    if (field.constraints?.max !== undefined) schema = schema.max(field.constraints.max);
    return schema;
  }),
  strategy('money', () =>
    z.strictObject({
      amountMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
      currency: z.string().regex(/^[A-Z]{3}$/),
    }),
  ),
  strategy('date', () => z.iso.date()),
  strategy('boolean', () => z.boolean()),
  strategy('select', (field) => z.enum(optionValues(field))),
  strategy('multiselect', (field) =>
    z.array(z.enum(optionValues(field))).refine(unique, { error: 'duplicate_values' }),
  ),
  strategy('url', () => z.url({ protocol: /^https?$/ }).max(URL_MAX)),
  strategy('rating', () => z.number().int().min(1).max(5)),
  strategy('platform', () => z.uuid()),
  strategy('textList', (field) =>
    z
      .array(
        z
          .string()
          .trim()
          .min(1)
          .max(field.constraints?.maxLength ?? DEFAULT_TEXT_MAX),
      )
      .max(field.constraints?.maxItems ?? DEFAULT_LIST_MAX),
  ),
];

/** Registro de estrategias por tipo de dato. */
export class FieldTypeRegistry {
  private readonly strategies = new Map<DataType, FieldTypeStrategy>();

  constructor(strategies: readonly FieldTypeStrategy[] = DEFAULT_FIELD_TYPE_STRATEGIES) {
    for (const s of strategies) this.register(s);
  }

  register(strategy: FieldTypeStrategy): this {
    this.strategies.set(strategy.dataType, strategy);
    return this;
  }

  get(dataType: DataType): FieldTypeStrategy {
    const found = this.strategies.get(dataType);
    if (!found) {
      // Error de programación: un tipo de dato sin estrategia registrada.
      throw new Error(`Tipo de dato sin estrategia: ${dataType}`);
    }
    return found;
  }
}
