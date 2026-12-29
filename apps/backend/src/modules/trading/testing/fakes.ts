import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok } from '../../../shared-kernel/domain/result.js';
import type {
  Blocks,
  ConductRecord,
  CopiedItem,
  Directory,
  Inventory,
  InventoryItem,
  PersonRef,
} from '../application/ports/inventory.js';

/** Inventario en memoria: ítems por id y colecciones por dueño y tipo. */
export class FakeInventory implements Inventory {
  readonly items = new Map<string, InventoryItem & { status: 'owned' | 'sold' }>();
  readonly collections = new Map<string, { ownerId: string; typeId: string }>();
  readonly copies: CopiedItem[] = [];
  readonly discarded: CopiedItem[] = [];
  /** Si se rellena, la copia de ese ítem falla (para probar la marcha atrás). */
  failCopyOf: string | null = null;
  /** Igual, pero con una excepción inesperada en la copia o en la entrega de ese ítem. */
  throwOnCopyOf: string | null = null;
  throwOnReleaseOf: string | null = null;
  private next = 0;

  addCollection(id: string, ownerId: string, typeId = 'videogames'): void {
    this.collections.set(id, { ownerId, typeId });
  }

  addItem(item: Partial<InventoryItem> & Pick<InventoryItem, 'id' | 'ownerId'>): void {
    this.items.set(item.id, {
      title: item.id,
      typeId: 'videogames',
      hidden: false,
      collectionPublic: true,
      ...item,
      status: 'owned',
    });
  }

  find(itemId: string): Promise<InventoryItem | null> {
    const item = this.items.get(itemId);
    return Promise.resolve(item?.status === 'owned' ? item : null);
  }

  collectionType(userId: string, collectionId: string): Promise<string | null> {
    const collection = this.collections.get(collectionId);
    return Promise.resolve(collection?.ownerId === userId ? collection.typeId : null);
  }

  copy(
    sourceItemId: string,
    targetUserId: string,
    targetCollectionId: string,
  ): ReturnType<Inventory['copy']> {
    if (this.throwOnCopyOf === sourceItemId) return Promise.reject(new Error('copy boom'));
    if (this.failCopyOf === sourceItemId) {
      return Promise.resolve(err(new NotFoundError('collection_not_found')));
    }
    const copy = {
      id: `copy-${String(++this.next)}`,
      collectionId: targetCollectionId,
      ownerId: targetUserId,
    };
    this.copies.push(copy);
    return Promise.resolve(ok(copy));
  }

  release(itemId: string, ownerId: string): ReturnType<Inventory['release']> {
    if (this.throwOnReleaseOf === itemId) return Promise.reject(new Error('release boom'));
    const item = this.items.get(itemId);
    if (item?.ownerId !== ownerId || item.status !== 'owned') {
      return Promise.resolve(err(new NotFoundError('item_not_found')));
    }
    item.status = 'sold';
    return Promise.resolve(ok(undefined));
  }

  restore(itemId: string, ownerId: string): Promise<void> {
    const item = this.items.get(itemId);
    if (item?.ownerId === ownerId && item.status === 'sold') item.status = 'owned';
    return Promise.resolve();
  }

  discard(copy: CopiedItem): Promise<void> {
    this.discarded.push(copy);
    return Promise.resolve();
  }
}

export class FakeDirectory implements Directory {
  constructor(private readonly people: readonly PersonRef[]) {}

  findByHandle(handle: string): Promise<PersonRef | null> {
    return Promise.resolve(this.people.find((p) => p.handle === handle) ?? null);
  }

  find(userIds: readonly string[]): Promise<PersonRef[]> {
    return Promise.resolve(this.people.filter((p) => userIds.includes(p.userId)));
  }
}

export class FakeBlocks implements Blocks {
  readonly pairs: [string, string][] = [];

  areBlocked(firstId: string, secondId: string): Promise<boolean> {
    return Promise.resolve(
      this.pairs.some(
        ([a, b]) => (a === firstId && b === secondId) || (a === secondId && b === firstId),
      ),
    );
  }
}

/** Denuncias confirmadas por persona. */
export class FakeConductRecord implements ConductRecord {
  readonly confirmed = new Map<string, number>();

  confirmedReportsAgainst(userId: string): Promise<number> {
    return Promise.resolve(this.confirmed.get(userId) ?? 0);
  }
}
