import type { WishRepository } from '../application/ports/wish-repository.js';
import { Wish } from '../domain/wish.js';

/** Fake en memoria del puerto WishRepository, con la misma semántica que el de PostgreSQL. */
export class InMemoryWishRepository implements WishRepository {
  private readonly rows = new Map<string, Wish>();

  insert(wish: Wish): Promise<void> {
    if (this.rows.has(wish.id)) return Promise.reject(new Error(`Deseo duplicado: ${wish.id}`));
    this.rows.set(wish.id, Wish.restore(wish.toProps()));
    return Promise.resolve();
  }

  listByOwner(ownerId: string): Promise<Wish[]> {
    return Promise.resolve(
      [...this.rows.values()]
        .filter((w) => w.ownerId === ownerId)
        .sort(
          (a, b) =>
            b.toProps().createdAt.getTime() - a.toProps().createdAt.getTime() ||
            b.id.localeCompare(a.id),
        )
        .map((w) => Wish.restore(w.toProps())),
    );
  }

  countByOwner(ownerId: string): Promise<number> {
    return Promise.resolve([...this.rows.values()].filter((w) => w.ownerId === ownerId).length);
  }

  deleteOwned(id: string, ownerId: string): Promise<boolean> {
    const found = this.rows.get(id);
    if (found?.ownerId !== ownerId) return Promise.resolve(false);
    this.rows.delete(id);
    return Promise.resolve(true);
  }

  findByCatalogEntry(catalogEntryId: string): Promise<Wish[]> {
    return Promise.resolve(
      [...this.rows.values()]
        .filter((w) => w.toProps().catalogEntryId === catalogEntryId)
        .map((w) => Wish.restore(w.toProps())),
    );
  }
}
