import type { Item } from '../../domain/item.js';

/** Persistencia de ítems. Toda lectura filtra por colección y propietario. */
export interface ItemRepository {
  findOwned(collectionId: string, itemId: string, ownerId: string): Promise<Item | null>;
  /** Un ítem por su id, sea de quien sea: solo para casos de uso que ya comprueban a quién pertenece. */
  findById(itemId: string): Promise<Item | null>;
  insert(item: Item): Promise<void>;
  /** Guarda solo si la versión almacenada es la anterior (bloqueo optimista). */
  update(item: Item): Promise<boolean>;
  /** Borra un ítem propio que no esté reservado por un acuerdo. */
  deleteOwned(collectionId: string, itemId: string, ownerId: string): Promise<boolean>;
  /**
   * Reserva el ítem para un acuerdo (ADR 072) en una sola escritura condicionada: solo si es de
   * esa persona, está en propiedad y nadie lo ha reservado. Suma uno a la versión.
   */
  reserve(itemId: string, ownerId: string, agreementId: string, now: Date): Promise<boolean>;
  /** Libera la reserva, solo si sigue siendo de ese acuerdo. Suma uno a la versión. */
  release(itemId: string, agreementId: string, now: Date): Promise<boolean>;
  /** Entrega el ítem reservado por ese acuerdo: pasa a vendido y queda libre. */
  handOver(itemId: string, agreementId: string, now: Date): Promise<boolean>;
  /** Si alguno de los ítems de la colección está reservado. */
  hasReserved(collectionId: string): Promise<boolean>;
}

export const ITEM_REPOSITORY = Symbol('ItemRepository');
