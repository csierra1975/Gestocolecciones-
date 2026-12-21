import type {
  ItemOutline,
  ItemPage,
  ItemPageRequest,
  ItemReader,
  PurchaseSample,
} from '../application/ports/item-reader.js';
import type { ItemRepository } from '../application/ports/item-repository.js';
import { Item, type ItemProps } from '../domain/item.js';
import { isSatisfiedBy, sortValueOf, type ItemSpec } from '../domain/item-specification.js';

/** Repositorio de ítems en memoria con la misma semántica que el de PostgreSQL. */
export class InMemoryItemRepository implements ItemRepository, ItemReader {
  private readonly rows = new Map<string, Item>();

  /** Datos de todos los ítems, para el lado de lectura de estadísticas en memoria. */
  allProps(): ItemProps[] {
    return [...this.rows.values()].map((item) => item.toProps());
  }

  findOwned(collectionId: string, itemId: string, ownerId: string): Promise<Item | null> {
    const item = this.rows.get(itemId);
    const owned = item && item.collectionId === collectionId && item.ownerId === ownerId;
    return Promise.resolve(owned ? item : null);
  }

  findById(itemId: string): Promise<Item | null> {
    return Promise.resolve(this.rows.get(itemId) ?? null);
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
    // Como en PostgreSQL, editar no cambia la reserva.
    const lockedBy = stored.toProps().lockedBy;
    this.rows.set(item.id, Item.restore({ ...item.toProps(), lockedBy }));
    return Promise.resolve(true);
  }

  async deleteOwned(collectionId: string, itemId: string, ownerId: string): Promise<boolean> {
    const found = await this.findOwned(collectionId, itemId, ownerId);
    if (!found || found.locked) return false;
    this.rows.delete(itemId);
    return true;
  }

  reserve(itemId: string, ownerId: string, agreementId: string, now: Date): Promise<boolean> {
    const p = this.rows.get(itemId)?.toProps();
    if (p?.ownerId !== ownerId || p.status !== 'owned' || p.lockedBy !== null) {
      return Promise.resolve(false);
    }
    this.rows.set(
      itemId,
      Item.restore({ ...p, lockedBy: agreementId, version: p.version + 1, updatedAt: now }),
    );
    return Promise.resolve(true);
  }

  release(itemId: string, agreementId: string, now: Date): Promise<boolean> {
    const p = this.rows.get(itemId)?.toProps();
    if (p?.lockedBy !== agreementId) return Promise.resolve(false);
    this.rows.set(
      itemId,
      Item.restore({ ...p, lockedBy: null, version: p.version + 1, updatedAt: now }),
    );
    return Promise.resolve(true);
  }

  handOver(itemId: string, agreementId: string, now: Date): Promise<boolean> {
    const p = this.rows.get(itemId)?.toProps();
    if (p?.lockedBy !== agreementId) return Promise.resolve(false);
    this.rows.set(
      itemId,
      Item.restore({
        ...p,
        status: 'sold',
        lockedBy: null,
        version: p.version + 1,
        updatedAt: now,
      }),
    );
    return Promise.resolve(true);
  }

  hasReserved(collectionId: string): Promise<boolean> {
    return Promise.resolve(this.all().some((i) => i.collectionId === collectionId && i.locked));
  }

  list(spec: ItemSpec, page: ItemPageRequest): Promise<ItemPage> {
    const { field, direction } = page.sort;
    const sign = direction === 'asc' ? 1 : -1;
    const key = (item: Item) => [sortValueOf(item, field), item.id] as const;
    const compare = (a: readonly [string, string], b: readonly [string, string]) =>
      sign * (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
    const after = page.after ? ([page.after.value, page.after.id] as const) : null;
    const matching = this.all()
      .filter((item) => isSatisfiedBy(spec, item))
      .sort((a, b) => compare(key(a), key(b)))
      .filter((item) => !after || compare(key(item), after) > 0);
    const items = matching.slice(0, page.limit);
    const last = items.at(-1);
    const next =
      matching.length > page.limit && last
        ? { value: sortValueOf(last, field), id: last.id }
        : null;
    return Promise.resolve({ items, next });
  }

  outline(spec: ItemSpec): Promise<readonly ItemOutline[]> {
    return Promise.resolve(
      this.all()
        .filter((item) => isSatisfiedBy(spec, item))
        .map((item) => {
          const p = item.toProps();
          return {
            id: p.id,
            title: p.title,
            status: p.status,
            platformId: p.platformId,
            catalogEntryId: p.catalogEntryId,
            purchasePrice: p.purchasePrice
              ? { amountMinor: p.purchasePrice.amountMinor, currency: p.purchasePrice.currency }
              : null,
            createdAt: p.createdAt,
            updatedAt: p.updatedAt,
          };
        }),
    );
  }

  findMany(spec: ItemSpec, ids: readonly string[]): Promise<readonly Item[]> {
    return Promise.resolve(
      this.all().filter((item) => ids.includes(item.id) && isSatisfiedBy(spec, item)),
    );
  }

  findVisible(collectionId: string, itemId: string): Promise<Item | null> {
    const item = this.rows.get(itemId);
    return Promise.resolve(
      item && item.collectionId === collectionId && !item.hidden ? item : null,
    );
  }

  findVisibleByIds(ids: readonly string[]): Promise<readonly Item[]> {
    return Promise.resolve(
      ids.flatMap((id) => {
        const item = this.rows.get(id);
        return item && !item.hidden ? [item] : [];
      }),
    );
  }

  countVisible(collectionIds: readonly string[]): Promise<ReadonlyMap<string, number>> {
    const counts = new Map<string, number>();
    for (const item of this.rows.values()) {
      if (collectionIds.includes(item.collectionId) && !item.hidden) {
        counts.set(item.collectionId, (counts.get(item.collectionId) ?? 0) + 1);
      }
    }
    return Promise.resolve(counts);
  }

  countCatalogued(ownerId: string): Promise<number> {
    return Promise.resolve(
      [...this.rows.values()].filter(
        (i) => i.ownerId === ownerId && i.details().status !== 'wishlist',
      ).length,
    );
  }

  purchaseSamples(since: string): Promise<readonly PurchaseSample[]> {
    const samples: PurchaseSample[] = [];
    for (const item of this.rows.values()) {
      const details = item.details();
      const price = details.purchasePrice;
      const day = details.acquiredAt ?? item.toProps().createdAt.toISOString().slice(0, 10);
      if (!item.catalogEntryId || !price || details.status === 'wishlist' || day < since) continue;
      samples.push({
        catalogEntryId: item.catalogEntryId,
        platformId: item.platformId,
        ownerId: item.ownerId,
        amountMinor: price.amountMinor,
        currency: price.currency,
      });
    }
    return Promise.resolve(samples);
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
