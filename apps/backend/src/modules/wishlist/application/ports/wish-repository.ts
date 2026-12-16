import type { Wish } from '../../domain/wish.js';

export interface WishRepository {
  insert(wish: Wish): Promise<void>;
  /** Del más reciente al más antiguo. */
  listByOwner(ownerId: string): Promise<Wish[]>;
  countByOwner(ownerId: string): Promise<number>;
  deleteOwned(id: string, ownerId: string): Promise<boolean>;
  /** Deseos con esa ficha de catálogo, de cualquier persona. */
  findByCatalogEntry(catalogEntryId: string): Promise<Wish[]>;
}

export const WISH_REPOSITORY = Symbol('WishRepository');
