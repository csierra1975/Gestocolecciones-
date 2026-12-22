import type { ConditionScaleGrade } from './condition-scales.js';
import type { FieldDefinition, FieldOption } from './field-definition.js';

/**
 * Catálogo del estado de conservación de una clase de ítem: qué componentes se valoran por
 * separado y qué defectos se pueden marcar.
 */
export interface ConditionCatalog {
  readonly components: readonly FieldOption[];
  readonly defects: readonly FieldOption[];
  /** Notas admitidas, de mejor a peor. Sin ellas, la escala general. */
  readonly grades?: readonly ConditionScaleGrade[];
  /** Si se apunta la empresa y la nota de una gradación profesional. */
  readonly professionalGrading?: boolean;
}

/** Clase de ítem de un tipo de colección (Juego, Consola, Accesorio...). */
export interface ItemKindDefinition {
  readonly kind: string;
  readonly labelKey: string;
  readonly fields: readonly FieldDefinition[];
  readonly condition: ConditionCatalog;
}

/** Identificadores de obra que se saben reconocer en lo que se busca. */
export type WorkIdentifierScheme = 'isbn13';
export type WorkIdentification = 'barcode' | 'photo' | 'voice';

/**
 * La obra de un tipo de colección (ADR 084): lo que comparten las copias idénticas y lo que
 * hace falta para buscarla y mostrarla sin condiciones por tipo.
 */
export interface WorkDefinition {
  /** Clase de ítem que tiene ficha: `game`, `movie`... */
  readonly kind: string;
  /** Datos propios de la ficha, en el orden en que se enseñan. Se guardan en `data`. */
  readonly facts: readonly FieldDefinition[];
  /** Claves de `facts` que distinguen dos obras con el mismo título; forman el subtítulo. */
  readonly subtitleFacts: readonly string[];
  /**
   * Filtros del buscador, además del texto. `year` se compara con el año de la obra; el resto,
   * con el dato de la ficha de la misma clave.
   */
  readonly searchFilters: readonly FieldDefinition[];
  /**
   * Cuándo basta con el catálogo propio: con un título parecido (`title`) o solo si coincide un
   * identificador exacto (`identifier`). Con `identifier`, buscar por texto va al proveedor.
   */
  readonly catalogMatch: 'title' | 'identifier';
  /**
   * Claves de `facts` que identifican la obra por sí solas (`isbn13`). Si lo buscado es uno de
   * ellos, el catálogo propio responde sin preguntar fuera.
   */
  readonly identifiers?: readonly WorkIdentifierScheme[];
  /** Formas de identificar la obra que ofrece el buscador, además de escribir. */
  readonly identifyBy?: readonly WorkIdentification[];
  /** Claves de `facts` por las que se puede agrupar la colección. */
  readonly groupings?: readonly string[];
  /** Resultados de una búsqueda si no se pide otra cosa. */
  readonly searchLimit?: number;
  /** Proporción de la portada (CSS `aspect-ratio`) y si se puede recortar para llenarla. */
  readonly cover: { readonly ratio: string; readonly crop: boolean };
}

/** Tipo de colección versionado: sus clases de ítem y los campos de cada una. */
export interface CollectionTypeDefinition {
  readonly id: string;
  readonly version: number;
  readonly labelKey: string;
  readonly kinds: readonly ItemKindDefinition[];
  /** La obra, si el tipo tiene fichas de catálogo y alta asistida. */
  readonly work?: WorkDefinition;
  /** `false` si la mediana mezclaría copias no comparables (ADR 085) o no hay ficha (ADR 087). */
  readonly marketEstimate?: boolean;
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
