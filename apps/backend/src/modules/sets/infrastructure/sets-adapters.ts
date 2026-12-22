import type { BrowseItems, GetCollection } from '../../collections/index.js';
import type { GetWorkDefinition } from '../../type-system/index.js';
import type { Holding } from '../domain/collection-set.js';
import type { Holdings } from '../application/ports/ports.js';

const PAGE_SIZE = 100;
/** Tope de seguridad: 100 páginas, es decir, 10 000 ítems por colección. */
const MAX_PAGES = 100;

/** Los ítems en propiedad de una colección, a través de los casos de uso que exporta collections. */
export class CollectionHoldings implements Holdings {
  constructor(
    private readonly collections: Pick<GetCollection, 'execute'>,
    private readonly browseItems: Pick<BrowseItems, 'execute'>,
    private readonly works: Pick<GetWorkDefinition, 'execute'>,
  ) {}

  async ownedIn(userId: string, collectionId: string): Promise<readonly Holding[] | null> {
    const collection = await this.collections.execute({ userId, collectionId });
    if (!collection.ok) return null;
    const work = this.works.execute({ typeId: collection.value.typeId });
    const ambiguousTitle = work?.catalogMatch === 'identifier';
    const holdings: Holding[] = [];
    let after: Parameters<BrowseItems['execute']>[0]['after'];
    for (let page = 0; page < MAX_PAGES; page++) {
      const result = await this.browseItems.execute({
        userId,
        collectionId,
        filters: { status: 'owned' },
        sort: { field: 'createdAt', direction: 'asc' },
        groupBy: null,
        limit: PAGE_SIZE,
        ...(after ? { after } : {}),
      });
      if (!result.ok) return page === 0 ? null : holdings;
      for (const { item, subtitle } of result.value.items) {
        holdings.push({
          title: item.toProps().title,
          catalogEntryId: item.catalogEntryId,
          ...(ambiguousTitle ? { subtitle, ambiguousTitle } : {}),
        });
      }
      if (!result.value.next) break;
      after = result.value.next;
    }
    return holdings;
  }
}
