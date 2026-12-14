import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { findKind } from '../domain/collection-type-definition.js';
import type { TypeRegistry } from '../domain/type-registry.js';
import type { AttributesValidator, FieldValues } from './ports/attributes-validator.js';

export interface ValidateItemAttributesCommand {
  readonly typeId: string;
  readonly kind: string;
  readonly attributes: unknown;
}

/**
 * Comprueba que la clase de ítem pertenece al tipo y valida sus campos específicos.
 * Es la API que usa el módulo de colecciones al guardar un ítem.
 */
export class ValidateItemAttributes {
  constructor(
    private readonly registry: TypeRegistry,
    private readonly validator: AttributesValidator,
  ) {}

  execute(command: ValidateItemAttributesCommand): Result<FieldValues, ValidationError> {
    const type = this.registry.find(command.typeId);
    if (!type) {
      return err(new ValidationError([{ path: 'typeId', code: 'unknown_collection_type' }]));
    }
    const kind = findKind(type, command.kind);
    if (!kind) {
      return err(new ValidationError([{ path: 'kind', code: 'unknown_item_kind' }]));
    }
    const result = this.validator.validate(kind.fields, command.attributes);
    if (!result.ok) {
      const issues = result.error.issues.map((issue) => ({
        ...issue,
        path: issue.path ? `attributes.${issue.path}` : 'attributes',
      }));
      return err(new ValidationError(issues));
    }
    return ok(result.value);
  }
}
