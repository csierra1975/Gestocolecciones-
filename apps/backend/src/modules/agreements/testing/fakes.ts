import { ConflictError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok } from '../../../shared-kernel/domain/result.js';
import type {
  AvailableItem,
  Blocks,
  Directory,
  Inventory,
  PersonRef,
} from '../application/ports/parties.js';

interface StoredItem extends AvailableItem {
  status: 'owned' | 'sold';
  lockedBy: string | null;
}

/** Inventario en memoria con las mismas reglas de reserva que collections (ADR 074). */
export class FakeInventory implements Inventory {
  readonly items = new Map<string, StoredItem>();

  addItem(item: Partial<AvailableItem> & Pick<AvailableItem, 'id' | 'ownerId'>): void {
    this.items.set(item.id, {
      title: item.id,
      hidden: false,
      collectionPublic: true,
      ...item,
      status: 'owned',
      lockedBy: null,
    });
  }

  find(itemId: string): Promise<AvailableItem | null> {
    const item = this.items.get(itemId);
    return Promise.resolve(item?.status === 'owned' && item.lockedBy === null ? item : null);
  }

  reserve(
    agreementId: string,
    ownerId: string,
    itemIds: readonly string[],
  ): ReturnType<Inventory['reserve']> {
    const items = itemIds.map((id) => this.items.get(id));
    const free = items.every(
      (i) => i?.ownerId === ownerId && i.status === 'owned' && i.lockedBy === null,
    );
    if (!free) return Promise.resolve(err(new ConflictError('item_unavailable')));
    for (const item of items) if (item) item.lockedBy = agreementId;
    return Promise.resolve(ok(undefined));
  }

  release(agreementId: string, itemIds: readonly string[]): Promise<void> {
    for (const id of itemIds) {
      const item = this.items.get(id);
      if (item?.lockedBy === agreementId) item.lockedBy = null;
    }
    return Promise.resolve();
  }

  handOver(agreementId: string, itemIds: readonly string[]): Promise<void> {
    for (const id of itemIds) {
      const item = this.items.get(id);
      if (item?.lockedBy === agreementId) {
        item.lockedBy = null;
        item.status = 'sold';
      }
    }
    return Promise.resolve();
  }

  lockOf(itemId: string): string | null | undefined {
    return this.items.get(itemId)?.lockedBy;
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
