import type { CollectionTypeDefinition } from '../domain/collection-type-definition.js';
import type { TypeRegistry } from '../domain/type-registry.js';

/** Tipos de colección disponibles con sus clases de ítem y campos. */
export class ListCollectionTypes {
  constructor(private readonly registry: TypeRegistry) {}

  execute(): readonly CollectionTypeDefinition[] {
    return this.registry.list();
  }
}
