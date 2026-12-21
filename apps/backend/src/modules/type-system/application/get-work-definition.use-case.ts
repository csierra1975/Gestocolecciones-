import type { WorkDefinition } from '../domain/collection-type-definition.js';
import type { TypeRegistry } from '../domain/type-registry.js';

/** La obra de un tipo de colección; `null` si el tipo no existe o no tiene fichas. */
export class GetWorkDefinition {
  constructor(private readonly registry: TypeRegistry) {}

  execute(query: { typeId: string }): WorkDefinition | null {
    return this.registry.find(query.typeId)?.work ?? null;
  }
}
