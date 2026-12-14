import type { ValidationError } from '../../../../shared-kernel/domain/domain-error.js';
import type { Result } from '../../../../shared-kernel/domain/result.js';
import type { FieldDefinition } from '../../domain/field-definition.js';

/** Valores de campos ya validados y normalizados, por clave. */
export type FieldValues = Readonly<Record<string, unknown>>;

/**
 * Valida un mapa de valores contra una lista de definiciones de campos. Rechaza claves
 * desconocidas y devuelve los valores normalizados. Las rutas de los errores son las claves.
 */
export interface AttributesValidator {
  validate(
    fields: readonly FieldDefinition[],
    values: unknown,
  ): Result<FieldValues, ValidationError>;
}

export const ATTRIBUTES_VALIDATOR = Symbol('AttributesValidator');
