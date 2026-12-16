/** Lo que la lista de deseos necesita saber del catálogo. */
export interface Catalog {
  exists(entryId: string): Promise<boolean>;
}

export const CATALOG = Symbol('WishlistCatalog');
