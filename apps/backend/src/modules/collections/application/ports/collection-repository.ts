import type { Collection } from '../../domain/collection.js';

/** Persistencia de colecciones. Toda lectura filtra por propietario. */
export interface CollectionRepository {
  findOwned(id: string, ownerId: string): Promise<Collection | null>;
  /** Colecciones del usuario, de la más reciente a la más antigua. */
  listOwned(ownerId: string): Promise<readonly Collection[]>;
  /**
   * Colección que su dueña comparte, sin filtrar por propietario: es la única lectura que no lo
   * hace y la usan solo las vistas públicas. `ref` es el enlace secreto vigente o, si la
   * colección es pública, también su id (`Collection.isSharedAs`).
   */
  findShared(ref: string): Promise<Collection | null>;
  /** Colecciones públicas de un usuario, de la publicada más recientemente a la más antigua. */
  listPublicByOwner(ownerId: string): Promise<readonly Collection[]>;
  /** De entre `ids`, las colecciones públicas (para el portal y el feed). */
  findPublicByIds(ids: readonly string[]): Promise<readonly Collection[]>;
  insert(collection: Collection): Promise<void>;
  /**
   * Guarda una edición solo si la versión almacenada es la anterior a la de `collection`
   * (bloqueo optimista). Devuelve false si otra edición se adelantó.
   */
  update(collection: Collection): Promise<boolean>;
  /** Devuelve false si no existe o no es del usuario. */
  deleteOwned(id: string, ownerId: string): Promise<boolean>;
}

export const COLLECTION_REPOSITORY = Symbol('CollectionRepository');
