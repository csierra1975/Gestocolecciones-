import type { Item, ItemStatus } from './item.js';

/**
 * Especificaciones combinables de ítems (patrón Specification). Son datos: el repositorio de
 * PostgreSQL las traduce a SQL parametrizado y el fake en memoria las evalúa con
 * `isSatisfiedBy`. Las claves de atributos llegan ya validadas contra el esquema del tipo y las de campos
 * propios contra la definición de la colección.
 */
export type ItemSpec =
  | { readonly type: 'and'; readonly specs: readonly ItemSpec[] }
  | { readonly type: 'ownedBy'; readonly userId: string }
  | { readonly type: 'inCollection'; readonly collectionId: string }
  | { readonly type: 'ofKind'; readonly kind: string }
  | { readonly type: 'onPlatform'; readonly platformId: string }
  | { readonly type: 'withStatus'; readonly status: ItemStatus }
  | { readonly type: 'titleMatches'; readonly text: string }
  /** Ítems que su dueña no ha ocultado (los únicos que salen en una colección compartida). */
  | { readonly type: 'notHidden' }
  /** El atributo es igual al valor o, si es una lista, lo contiene. */
  | { readonly type: 'attributeContains'; readonly key: string; readonly value: unknown }
  /** Igual que `attributeContains`, sobre los valores de los campos propios de la colección. */
  | { readonly type: 'customValueContains'; readonly key: string; readonly value: unknown };

export const and = (...specs: ItemSpec[]): ItemSpec => ({ type: 'and', specs });
export const ownedBy = (userId: string): ItemSpec => ({ type: 'ownedBy', userId });
export const inCollection = (collectionId: string): ItemSpec => ({
  type: 'inCollection',
  collectionId,
});
export const ofKind = (kind: string): ItemSpec => ({ type: 'ofKind', kind });
export const onPlatform = (platformId: string): ItemSpec => ({ type: 'onPlatform', platformId });
export const withStatus = (status: ItemStatus): ItemSpec => ({ type: 'withStatus', status });
export const notHidden = (): ItemSpec => ({ type: 'notHidden' });
export const titleMatches = (text: string): ItemSpec => ({ type: 'titleMatches', text });
export const attributeContains = (key: string, value: unknown): ItemSpec => ({
  type: 'attributeContains',
  key,
  value,
});

export const customValueContains = (key: string, value: unknown): ItemSpec => ({
  type: 'customValueContains',
  key,
  value,
});

const contains = (stored: unknown, value: unknown): boolean =>
  Array.isArray(stored) ? stored.includes(value) : stored === value;

/** Texto para buscar sin mayúsculas ni acentos (igual que `f_unaccent(lower(...))` en SQL). */
export function searchable(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

export function isSatisfiedBy(spec: ItemSpec, item: Item): boolean {
  const p = item.toProps();
  switch (spec.type) {
    case 'and':
      return spec.specs.every((s) => isSatisfiedBy(s, item));
    case 'ownedBy':
      return p.ownerId === spec.userId;
    case 'inCollection':
      return p.collectionId === spec.collectionId;
    case 'ofKind':
      return p.kind === spec.kind;
    case 'onPlatform':
      return p.platformId === spec.platformId;
    case 'withStatus':
      return p.status === spec.status;
    case 'notHidden':
      return !p.hidden;
    case 'titleMatches':
      return searchable(p.title).includes(searchable(spec.text));
    case 'attributeContains':
      return contains(p.attributes[spec.key], spec.value);
    case 'customValueContains':
      return contains(p.customValues[spec.key], spec.value);
  }
}

export const ITEM_SORT_FIELDS = ['createdAt', 'updatedAt', 'title'] as const;
export type ItemSortField = (typeof ITEM_SORT_FIELDS)[number];
export type SortDirection = 'asc' | 'desc';

export interface ItemSort {
  readonly field: ItemSortField;
  readonly direction: SortDirection;
}

/**
 * Posición tras el último ítem de una página (paginación por clave): valor del campo de
 * orden (fecha ISO o título en minúsculas) e id para desempatar.
 */
export interface ItemCursor {
  readonly value: string;
  readonly id: string;
}

/** Valor del campo de orden de un ítem, tal como se compara en el cursor. */
export function sortValueOf(item: Item, field: ItemSortField): string {
  const p = item.toProps();
  if (field === 'title') return p.title.toLowerCase();
  return (field === 'createdAt' ? p.createdAt : p.updatedAt).toISOString();
}
