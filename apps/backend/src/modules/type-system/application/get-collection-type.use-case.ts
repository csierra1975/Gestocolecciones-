import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { CollectionTypeDefinition } from '../domain/collection-type-definition.js';
import type { TypeRegistry } from '../domain/type-registry.js';

/** Esquema de un tipo de colección; lo usa el formulario dinámico. */
export class GetCollectionType {
  constructor(private readonly registry: TypeRegistry) {}

  execute(query: { typeId: string }): Result<CollectionTypeDefinition, NotFoundError> {
    const type = this.registry.find(query.typeId);
    return type ? ok(type) : err(new NotFoundError('collection_type_not_found'));
  }
}
