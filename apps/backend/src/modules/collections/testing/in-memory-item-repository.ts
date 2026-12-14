import type { ItemRepository } from '../application/ports/item-repository.js';
import { Item } from '../domain/item.js';

/** Repositorio de ítems en memoria con la misma semántica que el de PostgreSQL. */
export class InMemoryItemRepository implements ItemRepository {
  private readonly rows = new Map<string, Item>();

  findOwned(collectionId: string, itemId: string, ownerId: string): Promise<Item | null> {
    const item = this.rows.get(itemId);
    const owned = item && item.collectionId === collectionId && item.ownerId === ownerId;
    return Promise.resolve(owned ? item : null);
  }

  insert(item: Item): Promise<void> {
    if (this.rows.has(item.id)) return Promise.reject(new Error(`Ítem duplicado: ${item.id}`));
    this.rows.set(item.id, Item.restore(item.toProps()));
    return Promise.resolve();
  }

  update(item: Item): Promise<boolean> {
    const stored = this.rows.get(item.id);
    if (!stored || stored.version !== item.version - 1 || stored.ownerId !== item.ownerId) {
      return Promise.resolve(false);
    }
    this.rows.set(item.id, Item.restore(item.toProps()));
    return Promise.resolve(true);
  }

  async deleteOwned(collectionId: string, itemId: string, ownerId: string): Promise<boolean> {
    const found = await this.findOwned(collectionId, itemId, ownerId);
    if (!found) return false;
    this.rows.delete(itemId);
    return true;
  }

  /** Borra los ítems de una colección (lo que hace la cascada de la base de datos). */
  deleteByCollection(collectionId: string): void {
    for (const [id, item] of this.rows) {
      if (item.collectionId === collectionId) this.rows.delete(id);
    }
  }

  all(): Item[] {
    return [...this.rows.values()];
  }
}
