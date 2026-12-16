import type {
  AdFilter,
  AdRepository,
  ClosedSalePrice,
  Cursor,
  Page,
} from '../application/ports/ad-repository.js';
import { Ad, type AdProps } from '../domain/ad.js';

const iso = (date: Date) => date.toISOString();

/** Fake en memoria del puerto AdRepository, con la misma semántica que el de PostgreSQL. */
export class InMemoryAdRepository implements AdRepository {
  private readonly rows = new Map<string, Ad>();

  insert(ad: Ad): Promise<void> {
    if (this.rows.has(ad.id)) return Promise.reject(new Error(`Anuncio duplicado: ${ad.id}`));
    this.rows.set(ad.id, Ad.restore(ad.toProps()));
    return Promise.resolve();
  }

  findById(id: string): Promise<Ad | null> {
    const found = this.rows.get(id);
    return Promise.resolve(found ? Ad.restore(found.toProps()) : null);
  }

  update(ad: Ad): Promise<boolean> {
    const stored = this.rows.get(ad.id);
    if (!stored || stored.version !== ad.version - 1) return Promise.resolve(false);
    this.rows.set(ad.id, Ad.restore(ad.toProps()));
    return Promise.resolve(true);
  }

  deleteOwned(id: string, ownerId: string): Promise<boolean> {
    const found = this.rows.get(id);
    if (found?.ownerId !== ownerId) return Promise.resolve(false);
    this.rows.delete(id);
    return Promise.resolve(true);
  }

  closedSalePrices(since: Date): Promise<readonly ClosedSalePrice[]> {
    return Promise.resolve(
      [...this.rows.values()].flatMap((ad) => {
        const p = ad.toProps();
        return p.type === 'sell' &&
          p.status === 'closed' &&
          p.catalogEntryId &&
          p.price &&
          p.updatedAt.getTime() >= since.getTime()
          ? [
              {
                catalogEntryId: p.catalogEntryId,
                ownerId: p.ownerId,
                amountMinor: p.price.amountMinor,
                currency: p.price.currency,
              },
            ]
          : [];
      }),
    );
  }

  countOpenBy(ownerId: string, now: Date): Promise<number> {
    return Promise.resolve(
      [...this.rows.values()].filter((a) => a.ownerId === ownerId && a.isOpenAt(now)).length,
    );
  }

  pageOpen(filter: AdFilter, now: Date, limit: number, after?: Cursor): Promise<Page<Ad>> {
    const q = filter.q?.toLowerCase();
    return Promise.resolve(
      this.page(
        [...this.rows.values()]
          .filter((a) => a.isOpenAt(now))
          .map((a) => a.toProps())
          .filter((p) => !filter.type || p.type === filter.type)
          .filter((p) => !filter.catalogEntryId || p.catalogEntryId === filter.catalogEntryId)
          .filter((p) => !q || p.title.toLowerCase().includes(q)),
        limit,
        after,
      ),
    );
  }

  pageByOwner(ownerId: string, limit: number, after?: Cursor): Promise<Page<Ad>> {
    return Promise.resolve(
      this.page(
        [...this.rows.values()].map((a) => a.toProps()).filter((p) => p.ownerId === ownerId),
        limit,
        after,
      ),
    );
  }

  private page(all: AdProps[], limit: number, after?: Cursor): Page<Ad> {
    const ordered = all
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id))
      .filter(
        (p) =>
          !after ||
          iso(p.createdAt) < after.value ||
          (iso(p.createdAt) === after.value && p.id < after.id),
      );
    const items = ordered.slice(0, limit).map((p) => Ad.restore(p));
    const last = items.at(-1);
    const next =
      ordered.length > limit && last ? { value: iso(last.toProps().createdAt), id: last.id } : null;
    return { items, next };
  }
}
