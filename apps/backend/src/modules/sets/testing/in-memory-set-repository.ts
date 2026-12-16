import type { SetRepository } from '../application/ports/ports.js';
import { CollectionSet } from '../domain/collection-set.js';

/** Fake en memoria del puerto SetRepository, con la misma semántica que el de PostgreSQL. */
export class InMemorySetRepository implements SetRepository {
  private readonly rows = new Map<string, CollectionSet>();

  insert(set: CollectionSet): Promise<void> {
    if (this.rows.has(set.id)) return Promise.reject(new Error(`Set duplicado: ${set.id}`));
    this.rows.set(set.id, CollectionSet.restore(set.toProps()));
    return Promise.resolve();
  }

  save(set: CollectionSet): Promise<void> {
    if (this.rows.has(set.id)) this.rows.set(set.id, CollectionSet.restore(set.toProps()));
    return Promise.resolve();
  }

  findOwned(id: string, ownerId: string): Promise<CollectionSet | null> {
    const found = this.rows.get(id);
    return Promise.resolve(
      found?.ownerId === ownerId ? CollectionSet.restore(found.toProps()) : null,
    );
  }

  listByOwner(ownerId: string): Promise<CollectionSet[]> {
    return Promise.resolve(
      [...this.rows.values()]
        .filter((s) => s.ownerId === ownerId)
        .sort(
          (a, b) =>
            b.toProps().createdAt.getTime() - a.toProps().createdAt.getTime() ||
            b.id.localeCompare(a.id),
        )
        .map((s) => CollectionSet.restore(s.toProps())),
    );
  }

  countByOwner(ownerId: string): Promise<number> {
    return Promise.resolve([...this.rows.values()].filter((s) => s.ownerId === ownerId).length);
  }

  deleteOwned(id: string, ownerId: string): Promise<boolean> {
    const found = this.rows.get(id);
    if (found?.ownerId !== ownerId) return Promise.resolve(false);
    this.rows.delete(id);
    return Promise.resolve(true);
  }
}
