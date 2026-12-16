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
  /** Ítem no oculto de una colección, sin filtrar por propietario (vistas públicas). */
  findVisible(collectionId: string, itemId: string): Promise<Item | null>;
  /** De entre `ids`, los ítems no ocultos (sin filtrar por propietario). */
  findVisibleByIds(ids: readonly string[]): Promise<readonly Item[]>;
  /** Ítems no ocultos de cada colección; las que no tienen ninguno no aparecen. */
  countVisible(collectionIds: readonly string[]): Promise<ReadonlyMap<string, number>>;
  /** Ítems catalogados de una persona: todos los suyos salvo los de la lista de deseos. */
  countCatalogued(ownerId: string): Promise<number>;
  /**
   * Precios de compra (por unidad) de ítems ligados a una ficha del catálogo, comprados desde
   * `since` (o dados de alta, si no tienen fecha de compra). Sin la lista de deseos.
   */
  purchaseSamples(since: string): Promise<readonly PurchaseSample[]>;
}

/** Lo que pagó alguien por un ítem de una ficha. Lo agrega valuation (ADR 062). */
export interface PurchaseSample {
  readonly catalogEntryId: string;
  readonly platformId: string | null;
  readonly ownerId: string;
  readonly amountMinor: number;
  readonly currency: string;
}

export const ITEM_READER = Symbol('ItemReader');
