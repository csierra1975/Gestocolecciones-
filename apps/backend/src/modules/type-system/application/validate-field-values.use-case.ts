import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, type Result } from '../../../shared-kernel/domain/result.js';
import type { FieldDefinition } from '../domain/field-definition.js';
import type { AttributesValidator, FieldValues } from './ports/attributes-validator.js';

export interface ValidateFieldValuesCommand {
  readonly fields: readonly FieldDefinition[];
  readonly values: unknown;
  /** Prefijo de las rutas de error (`customValues` → `customValues.clave`). */
  readonly path: string;
}

/**
 * Valida valores contra una lista de definiciones con el mismo motor que los campos de las
 * clases (ADR 014). Lo usan los campos personalizados de cada colección.
 */
export class ValidateFieldValues {
  constructor(private readonly validator: AttributesValidator) {}

  execute(command: ValidateFieldValuesCommand): Result<FieldValues, ValidationError> {
    const result = this.validator.validate(command.fields, command.values);
    if (result.ok) return result;
    return err(
      new ValidationError(
        result.error.issues.map((issue) => ({
          ...issue,
          path: issue.path ? `${command.path}.${issue.path}` : command.path,
        })),
      ),
    );
  }
}
