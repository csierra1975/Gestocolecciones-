import type { Item } from '../../domain/item.js';

/** Persistencia de ítems. Toda lectura filtra por colección y propietario. */
export interface ItemRepository {
  findOwned(collectionId: string, itemId: string, ownerId: string): Promise<Item | null>;
  insert(item: Item): Promise<void>;
  /** Guarda solo si la versión almacenada es la anterior (bloqueo optimista). */
  update(item: Item): Promise<boolean>;
  deleteOwned(collectionId: string, itemId: string, ownerId: string): Promise<boolean>;
}

export const ITEM_REPOSITORY = Symbol('ItemRepository');
