import type { CollectionSet, Holding } from '../../domain/collection-set.js';

export interface SetRepository {
  insert(set: CollectionSet): Promise<void>;
  save(set: CollectionSet): Promise<void>;
  findOwned(id: string, ownerId: string): Promise<CollectionSet | null>;
  /** Del más reciente al más antiguo. */
  listByOwner(ownerId: string): Promise<CollectionSet[]>;
  countByOwner(ownerId: string): Promise<number>;
  deleteOwned(id: string, ownerId: string): Promise<boolean>;
}

export const SET_REPOSITORY = Symbol('SetRepository');

/** Lo que sets necesita saber de las colecciones (lo sabe `collections`). */
export interface Holdings {
  /** null si la colección no existe o no es de la persona; si no, sus ítems en propiedad. */
  ownedIn(userId: string, collectionId: string): Promise<readonly Holding[] | null>;
}

export const HOLDINGS = Symbol('SetsHoldings');
