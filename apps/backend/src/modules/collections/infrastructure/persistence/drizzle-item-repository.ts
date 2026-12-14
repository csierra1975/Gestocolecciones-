import { and, eq } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import { Money } from '../../../../shared-kernel/domain/money.js';
import type { ItemRepository } from '../../application/ports/item-repository.js';
import {
  Item,
  ITEM_SOURCES,
  ITEM_STATUSES,
  type ItemSource,
  type ItemStatus,
} from '../../domain/item.js';
import { items, type ItemRow } from './collections.schema.js';

/** Ítems en PostgreSQL. Todas las consultas filtran por colección y propietario. */
export class DrizzleItemRepository implements ItemRepository {
  constructor(private readonly db: Database) {}

  async findOwned(collectionId: string, itemId: string, ownerId: string): Promise<Item | null> {
    const [row] = await this.db
      .select()
      .from(items)
      .where(
        and(eq(items.id, itemId), eq(items.collectionId, collectionId), eq(items.ownerId, ownerId)),
      )
      .limit(1);
    return row ? toItem(row) : null;
  }

  async insert(item: Item): Promise<void> {
    await this.db.insert(items).values(toRow(item));
  }

  async update(item: Item): Promise<boolean> {
    // Id, colección, propietario y fecha de alta no cambian: no se escriben.
    const { id, collectionId, ownerId, ...row } = toRow(item);
    const updated = await this.db
      .update(items)
      .set({ ...row, createdAt: undefined })
      .where(
        and(
          eq(items.id, id),
          eq(items.collectionId, collectionId),
          eq(items.ownerId, ownerId),
          eq(items.version, item.version - 1),
        ),
      )
      .returning({ id: items.id });
    return updated.length === 1;
  }

  async deleteOwned(collectionId: string, itemId: string, ownerId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(items)
      .where(
        and(eq(items.id, itemId), eq(items.collectionId, collectionId), eq(items.ownerId, ownerId)),
      )
      .returning({ id: items.id });
    return deleted.length === 1;
  }
}

type ItemInsert = Omit<ItemRow, 'customValues' | 'overrides'>;

function toRow(item: Item): ItemInsert {
  const p = item.toProps();
  return {
    id: p.id,
    collectionId: p.collectionId,
    ownerId: p.ownerId,
    kind: p.kind,
    title: p.title,
    description: p.description,
    status: p.status,
    quantity: p.quantity,
    condition: p.condition?.grade ?? null,
    conditionDetails: p.condition,
    acquiredAt: p.acquiredAt,
    tags: [...p.tags],
    catalogEntryId: p.catalogEntryId,
    platformId: p.platformId,
    source: p.source,
    attributes: { ...p.attributes },
    purchasePriceMinor: p.purchasePrice?.amountMinor ?? null,
    purchaseCurrency: p.purchasePrice?.currency ?? null,
    purchasePlace: p.purchasePlace,
    version: p.version,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

function toItem(row: ItemRow): Item {
  return Item.restore({
    id: row.id,
    collectionId: row.collectionId,
    ownerId: row.ownerId,
    kind: row.kind,
    title: row.title,
    description: row.description,
    status: oneOf(ITEM_STATUSES, row.status, 'owned') as ItemStatus,
    quantity: row.quantity,
    condition: row.conditionDetails ?? null,
    acquiredAt: row.acquiredAt,
    tags: row.tags,
    purchasePrice: toMoney(row.purchasePriceMinor, row.purchaseCurrency),
    purchasePlace: row.purchasePlace,
    attributes: row.attributes,
    platformId: row.platformId,
    catalogEntryId: row.catalogEntryId,
    source: oneOf(ITEM_SOURCES, row.source, 'manual') as ItemSource,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

/** Las restricciones CHECK garantizan los valores; esto protege los tipos. */
function oneOf(values: readonly string[], value: string, fallback: string): string {
  return values.includes(value) ? value : fallback;
}

function toMoney(amountMinor: number | null, currency: string | null): Money | null {
  if (amountMinor === null || currency === null) return null;
  const money = Money.of(amountMinor, currency);
  return money.ok ? money.value : null;
}
