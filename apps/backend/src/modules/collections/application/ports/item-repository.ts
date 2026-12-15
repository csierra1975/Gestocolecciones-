import type { Item } from '../../domain/item.js';

/** Persistencia de ítems. Toda lectura filtra por colección y propietario. */
export interface ItemRepository {
  findOwned(collectionId: string, itemId: string, ownerId: string): Promise<Item | null>;
  /** Un ítem por su id, sea de quien sea: solo para casos de uso que ya comprueban a quién pertenece. */
  findById(itemId: string): Promise<Item | null>;
  insert(item: Item): Promise<void>;
  /** Guarda solo si la versión almacenada es la anterior (bloqueo optimista). */
  update(item: Item): Promise<boolean>;
  deleteOwned(collectionId: string, itemId: string, ownerId: string): Promise<boolean>;
}

export const ITEM_REPOSITORY = Symbol('ItemRepository');
