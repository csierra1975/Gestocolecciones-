import type { ListItems } from '../../collections/index.js';
import type { Holding } from '../domain/collection-set.js';
import type { Holdings } from '../application/ports/ports.js';

const PAGE_SIZE = 100;
/** Tope de seguridad: 100 páginas, es decir, 10 000 ítems por colección. */
const MAX_PAGES = 100;

/** Los ítems en propiedad de una colección, a través del caso de uso que exporta collections. */
export class CollectionHoldings implements Holdings {
  constructor(private readonly listItems: ListItems) {}

  async ownedIn(userId: string, collectionId: string): Promise<readonly Holding[] | null> {
    const holdings: Holding[] = [];
    let after: Parameters<ListItems['execute']>[0]['after'];
    for (let page = 0; page < MAX_PAGES; page++) {
      const result = await this.listItems.execute({
        userId,
        collectionId,
        filters: { status: 'owned' },
        sort: { field: 'createdAt', direction: 'asc' },
        limit: PAGE_SIZE,
        ...(after ? { after } : {}),
      });
      if (!result.ok) return page === 0 ? null : holdings;
      for (const item of result.value.items) {
        holdings.push({ title: item.toProps().title, catalogEntryId: item.catalogEntryId });
      }
      if (!result.value.next) break;
      after = result.value.next;
    }
    return holdings;
  }
}
