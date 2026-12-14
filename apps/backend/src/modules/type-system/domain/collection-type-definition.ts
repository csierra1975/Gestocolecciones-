import type { FieldDefinition } from './field-definition.js';

/** Clase de ítem de un tipo de colección (Juego, Consola, Accesorio...). */
export interface ItemKindDefinition {
  readonly kind: string;
  readonly labelKey: string;
  readonly fields: readonly FieldDefinition[];
}

/** Tipo de colección versionado: sus clases de ítem y los campos de cada una. */
export interface CollectionTypeDefinition {
  readonly id: string;
  readonly version: number;
  readonly labelKey: string;
  readonly kinds: readonly ItemKindDefinition[];
}

export function findKind(
  type: CollectionTypeDefinition,
  kind: string,
): ItemKindDefinition | undefined {
  return type.kinds.find((candidate) => candidate.kind === kind);
}
