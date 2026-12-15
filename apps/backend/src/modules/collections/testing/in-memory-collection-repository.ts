import type { CollectionRepository } from '../application/ports/collection-repository.js';
import { Collection } from '../domain/collection.js';

/** Repositorio en memoria con la misma semántica que el de PostgreSQL. */
export class InMemoryCollectionRepository implements CollectionRepository {
  private readonly rows = new Map<string, Collection>();

  findOwned(id: string, ownerId: string): Promise<Collection | null> {
    const found = this.rows.get(id);
    return Promise.resolve(found?.isOwnedBy(ownerId) ? found : null);
  }

  listOwned(ownerId: string): Promise<readonly Collection[]> {
    const owned = [...this.rows.values()].filter((c) => c.isOwnedBy(ownerId));
    owned.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id));
    return Promise.resolve(owned);
  }

  findShared(id: string): Promise<Collection | null> {
    const found = this.rows.get(id);
    return Promise.resolve(found?.isViewableByOthers() ? found : null);
  }

  listPublicByOwner(ownerId: string): Promise<readonly Collection[]> {
    const found = [...this.rows.values()].filter(
      (c) => c.isOwnedBy(ownerId) && c.visibility === 'public',
    );
    const time = (c: Collection) => c.publishedAt?.getTime() ?? 0;
    found.sort((a, b) => time(b) - time(a) || b.id.localeCompare(a.id));
    return Promise.resolve(found);
  }

  findPublicByIds(ids: readonly string[]): Promise<readonly Collection[]> {
    return Promise.resolve(
      ids.flatMap((id) => {
        const found = this.rows.get(id);
        return found?.visibility === 'public' ? [found] : [];
      }),
    );
  }

  insert(collection: Collection): Promise<void> {
    if (this.rows.has(collection.id)) {
      return Promise.reject(new Error(`Colección duplicada: ${collection.id}`));
    }
    this.rows.set(collection.id, Collection.restore(collection.toProps()));
    return Promise.resolve();
  }

  update(collection: Collection): Promise<boolean> {
    const stored = this.rows.get(collection.id);
    if (!stored || stored.version !== collection.version - 1) return Promise.resolve(false);
    this.rows.set(collection.id, Collection.restore(collection.toProps()));
    return Promise.resolve(true);
  }

  deleteOwned(id: string, ownerId: string): Promise<boolean> {
    const found = this.rows.get(id);
    if (!found?.isOwnedBy(ownerId)) return Promise.resolve(false);
    this.rows.delete(id);
    return Promise.resolve(true);
  }
}
