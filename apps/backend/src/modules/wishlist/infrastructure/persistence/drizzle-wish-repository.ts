import { and, count, desc, eq } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import { Money } from '../../../../shared-kernel/domain/money.js';
import type { WishRepository } from '../../application/ports/wish-repository.js';
import { Wish } from '../../domain/wish.js';
import { wishes, type WishRow } from './wishlist.schema.js';

export class DrizzleWishRepository implements WishRepository {
  constructor(private readonly db: Database) {}

  async insert(wish: Wish): Promise<void> {
    await this.db.insert(wishes).values(toRow(wish));
  }

  async listByOwner(ownerId: string): Promise<Wish[]> {
    const rows = await this.db
      .select()
      .from(wishes)
      .where(eq(wishes.ownerId, ownerId))
      .orderBy(desc(wishes.createdAt), desc(wishes.id));
    return rows.map(toWish);
  }

  async countByOwner(ownerId: string): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(wishes)
      .where(eq(wishes.ownerId, ownerId));
    return row?.n ?? 0;
  }

  async deleteOwned(id: string, ownerId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(wishes)
      .where(and(eq(wishes.id, id), eq(wishes.ownerId, ownerId)))
      .returning({ id: wishes.id });
    return deleted.length === 1;
  }

  async findByCatalogEntry(catalogEntryId: string): Promise<Wish[]> {
    const rows = await this.db
      .select()
      .from(wishes)
      .where(eq(wishes.catalogEntryId, catalogEntryId));
    return rows.map(toWish);
  }
}

function toRow(wish: Wish): WishRow {
  const p = wish.toProps();
  return {
    id: p.id,
    ownerId: p.ownerId,
    title: p.title,
    catalogEntryId: p.catalogEntryId,
    note: p.note,
    maxPriceMinor: p.maxPrice?.amountMinor ?? null,
    maxPriceCurrency: p.maxPrice?.currency ?? null,
    createdAt: p.createdAt,
  };
}

function toWish(row: WishRow): Wish {
  const max =
    row.maxPriceMinor !== null && row.maxPriceCurrency !== null
      ? Money.of(row.maxPriceMinor, row.maxPriceCurrency)
      : null;
  return Wish.restore({
    id: row.id,
    ownerId: row.ownerId,
    title: row.title,
    catalogEntryId: row.catalogEntryId,
    note: row.note,
    maxPrice: max?.ok ? max.value : null,
    createdAt: row.createdAt,
  });
}
