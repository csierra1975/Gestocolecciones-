import * as z from 'zod';
import { ValidationError, type FieldIssue } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type {
  AttributesValidator,
  FieldValues,
} from '../application/ports/attributes-validator.js';
import type { FieldDefinition } from '../domain/field-definition.js';
import { FieldTypeRegistry } from './field-type-strategies.js';

/**
 * Fábrica de validadores Zod a partir de las definiciones de campos. Los esquemas se
 * construyen una vez por lista de campos (las definiciones son inmutables) y se reutilizan.
 */
export class ZodAttributesValidator implements AttributesValidator {
  private readonly cache = new WeakMap<readonly FieldDefinition[], z.ZodType<FieldValues>>();

  constructor(private readonly fieldTypes = new FieldTypeRegistry()) {}

  validate(
    fields: readonly FieldDefinition[],
    values: unknown,
  ): Result<FieldValues, ValidationError> {
    const parsed = this.schemaFor(fields).safeParse(values);
    return parsed.success
      ? ok(parsed.data)
      : err(new ValidationError(toIssues(parsed.error, values)));
  }

  /** Esquema Zod estricto de una lista de campos: rechaza claves desconocidas. */
  schemaFor(fields: readonly FieldDefinition[]): z.ZodType<FieldValues> {
    let schema = this.cache.get(fields);
    if (!schema) {
      const shape: Record<string, z.ZodType> = {};
      for (const field of fields) {
        const fieldSchema = this.fieldTypes.get(field.dataType).schema(field);
        shape[field.key] = field.required ? fieldSchema : fieldSchema.optional();
      }
      schema = z.strictObject(shape);
      this.cache.set(fields, schema);
    }
    return schema;
  }
}

function toIssues(error: z.ZodError, values: unknown): FieldIssue[] {
  const present = (key: PropertyKey): boolean =>
    typeof values === 'object' && values !== null && Object.hasOwn(values, key);
  return error.issues.flatMap((issue) => {
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({ path: key, code: 'unknown_field' }));
    }
    const [key, ...rest] = issue.path;
    if (key !== undefined && rest.length === 0 && !present(key)) {
      return [{ path: String(key), code: 'required' }];
    }
    return [{ path: issue.path.join('.'), code: issue.code, message: issue.message }];
  });
}
