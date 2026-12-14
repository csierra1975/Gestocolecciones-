import type { Item } from '../../domain/item.js';
import type { ItemCursor, ItemSort, ItemSpec } from '../../domain/item-specification.js';

export interface ItemPageRequest {
  readonly sort: ItemSort;
  readonly limit: number;
  readonly after?: ItemCursor;
}

export interface ItemPage {
  readonly items: readonly Item[];
  /** Cursor para pedir la página siguiente, o null si no hay más. */
  readonly next: ItemCursor | null;
}

/** Consultas de listado de ítems (lado de lectura). */
export interface ItemReader {
  list(spec: ItemSpec, page: ItemPageRequest): Promise<ItemPage>;
}

export const ITEM_READER = Symbol('ItemReader');
