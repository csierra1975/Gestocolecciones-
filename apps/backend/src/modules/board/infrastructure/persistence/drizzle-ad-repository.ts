import { and, count, desc, eq, gt, gte, ilike, isNotNull, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import { Money } from '../../../../shared-kernel/domain/money.js';
import type {
  AdFilter,
  AdRepository,
  ClosedSalePrice,
  Cursor,
  Page,
} from '../../application/ports/ad-repository.js';
import { Ad, type AdStatus, type AdType } from '../../domain/ad.js';
import { ads, type AdRow } from './board.schema.js';

/** Escapa los comodines de LIKE para que el texto buscado se tome literalmente. */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

export class DrizzleAdRepository implements AdRepository {
  constructor(private readonly db: Database) {}

  async insert(ad: Ad): Promise<void> {
    await this.db.insert(ads).values(toRow(ad));
  }

  async findById(id: string): Promise<Ad | null> {
    const [row] = await this.db.select().from(ads).where(eq(ads.id, id)).limit(1);
    return row ? toAd(row) : null;
  }

  async update(ad: Ad): Promise<boolean> {
    // Id, dueño y fecha de alta no cambian: no se escriben.
    const row = toRow(ad);
    const updated = await this.db
      .update(ads)
      .set({
        status: row.status,
        title: row.title,
        description: row.description,
        catalogEntryId: row.catalogEntryId,
        priceMinor: row.priceMinor,
        currency: row.currency,
        version: row.version,
        updatedAt: row.updatedAt,
        expiresAt: row.expiresAt,
      })
      .where(and(eq(ads.id, row.id), eq(ads.ownerId, row.ownerId), eq(ads.version, ad.version - 1)))
      .returning({ id: ads.id });
    return updated.length === 1;
  }

  async deleteOwned(id: string, ownerId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(ads)
      .where(and(eq(ads.id, id), eq(ads.ownerId, ownerId)))
      .returning({ id: ads.id });
    return deleted.length === 1;
  }

  async closedSalePrices(since: Date): Promise<readonly ClosedSalePrice[]> {
    const rows = await this.db
      .select({
        catalogEntryId: ads.catalogEntryId,
        ownerId: ads.ownerId,
        amountMinor: ads.priceMinor,
        currency: ads.currency,
      })
      .from(ads)
      .where(
        and(
          eq(ads.type, 'sell'),
          eq(ads.status, 'closed'),
          isNotNull(ads.catalogEntryId),
          isNotNull(ads.priceMinor),
          gte(ads.updatedAt, since),
        ),
      );
    return rows.flatMap((r) =>
      r.catalogEntryId && r.amountMinor !== null && r.currency
        ? [
            {
              catalogEntryId: r.catalogEntryId,
              ownerId: r.ownerId,
              amountMinor: r.amountMinor,
              currency: r.currency,
            },
          ]
        : [],
    );
  }

  async countOpenBy(ownerId: string, now: Date): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(ads)
      .where(and(eq(ads.ownerId, ownerId), eq(ads.status, 'open'), gt(ads.expiresAt, now)));
    return row?.n ?? 0;
  }

  pageOpen(filter: AdFilter, now: Date, limit: number, after?: Cursor): Promise<Page<Ad>> {
    const conditions: SQL[] = [eq(ads.status, 'open'), gt(ads.expiresAt, now)];
    if (filter.type) conditions.push(eq(ads.type, filter.type));
    if (filter.catalogEntryId) conditions.push(eq(ads.catalogEntryId, filter.catalogEntryId));
    if (filter.q) conditions.push(ilike(ads.title, `%${escapeLike(filter.q)}%`));
    return this.page(conditions, limit, after);
  }

  pageByOwner(ownerId: string, limit: number, after?: Cursor): Promise<Page<Ad>> {
    return this.page([eq(ads.ownerId, ownerId)], limit, after);
  }

  private async page(conditions: SQL[], limit: number, after?: Cursor): Promise<Page<Ad>> {
    if (after) {
      conditions.push(sql`(${ads.createdAt}, ${ads.id}) < (${new Date(after.value)}, ${after.id})`);
    }
    const rows = await this.db
      .select()
      .from(ads)
      .where(and(...conditions))
      .orderBy(desc(ads.createdAt), desc(ads.id))
      .limit(limit + 1);
    const last = rows.length > limit ? rows[limit - 1] : undefined;
    return {
      items: rows.slice(0, limit).map(toAd),
      next: last ? { value: last.createdAt.toISOString(), id: last.id } : null,
    };
  }
}

function toRow(ad: Ad): AdRow {
  const p = ad.toProps();
  return {
    id: p.id,
    ownerId: p.ownerId,
    type: p.type,
    status: p.status,
    title: p.title,
    description: p.description,
    catalogEntryId: p.catalogEntryId,
    priceMinor: p.price?.amountMinor ?? null,
    currency: p.price?.currency ?? null,
    version: p.version,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    expiresAt: p.expiresAt,
  };
}

function toAd(row: AdRow): Ad {
  const price =
    row.priceMinor !== null && row.currency !== null
      ? Money.of(row.priceMinor, row.currency)
      : null;
  return Ad.restore({
    id: row.id,
    ownerId: row.ownerId,
    type: row.type as AdType,
    status: row.status as AdStatus,
    title: row.title,
    description: row.description,
    catalogEntryId: row.catalogEntryId,
    price: price?.ok ? price.value : null,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    expiresAt: row.expiresAt,
  });
}
