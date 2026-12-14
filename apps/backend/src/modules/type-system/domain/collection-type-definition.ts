import type { FieldDefinition, FieldOption } from './field-definition.js';

/**
 * Catálogo del estado de conservación de una clase de ítem: qué componentes se valoran por
 * separado y qué defectos se pueden marcar.
 */
export interface ConditionCatalog {
  readonly components: readonly FieldOption[];
  readonly defects: readonly FieldOption[];
}

/** Clase de ítem de un tipo de colección (Juego, Consola, Accesorio...). */
export interface ItemKindDefinition {
  readonly kind: string;
  readonly labelKey: string;
  readonly fields: readonly FieldDefinition[];
  readonly condition: ConditionCatalog;
}

/** Tipo de colección versionado: sus clases de ítem y los campos de cada una. */
export interface CollectionTypeDefinition {
  readonly id: string;
  readonly version: number;
  readonly labelKey: string;
  readonly kinds: readonly ItemKindDefinition[];
  /**
   * Campos personalizados que se sugieren al configurar una colección de este tipo. Al
   * aplicarlos, la etiqueta traducida pasa a ser la del campo de la persona.
   */
  readonly customFieldTemplates?: readonly FieldDefinition[];
}

export function findKind(
  type: CollectionTypeDefinition,
  kind: string,
): ItemKindDefinition | undefined {
  return type.kinds.find((candidate) => candidate.kind === kind);
}
