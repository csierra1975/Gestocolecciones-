import type { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { ListClosedSalePrices } from '../../board/index.js';
import type {
  GetCollection,
  GetItem,
  Item,
  ListItems,
  ListPurchaseSamples,
} from '../../collections/index.js';
import type { GetCollectionType } from '../../type-system/index.js';
import type { MarketPriceProvider, ValuationItems } from '../application/ports/valuation-ports.js';
import type { PriceSample } from '../domain/market-estimate.js';
import type { ValuedItem } from '../domain/value-history.js';

/** Lo que pagó la comunidad, a través de collections. */
export class CommunityPriceProvider implements MarketPriceProvider {
  readonly source = 'community' as const;

  constructor(private readonly purchases: ListPurchaseSamples) {}

  async samples(since: Date): Promise<readonly PriceSample[]> {
    const rows = await this.purchases.execute({ since: since.toISOString().slice(0, 10) });
    return rows.map((r) => ({ source: this.source, ...r }));
  }
}

/** Lo que pedían los anuncios Vendo cerrados, a través de board. */
export class BoardPriceProvider implements MarketPriceProvider {
  readonly source = 'board' as const;

  constructor(private readonly sales: ListClosedSalePrices) {}

  async samples(since: Date): Promise<readonly PriceSample[]> {
    const rows = await this.sales.execute({ since });
    return rows.map((r) => ({ source: this.source, platformId: null, ...r }));
  }
}

const PAGE_SIZE = 200;
/** Tope de ítems que se valoran de una colección (se leen en memoria). */
export const MAX_VALUED_ITEMS = 5000;

const toValued = (item: Item, estimable: boolean): ValuedItem => {
  const details = item.details();
  return {
    // Sin ficha no se estima: así se tratan los tipos cuya mediana no sería fiable (ADR 085).
    catalogEntryId: estimable ? item.catalogEntryId : null,
    platformId: item.platformId,
    quantity: details.quantity,
    held: details.status === 'owned' || details.status === 'lent',
    paid: details.purchasePrice
      ? { amountMinor: details.purchasePrice.amountMinor, currency: details.purchasePrice.currency }
      : null,
    since: details.acquiredAt
      ? new Date(`${details.acquiredAt}T00:00:00.000Z`)
      : item.toProps().createdAt,
  };
};

/** Los ítems propios, a través de los casos de uso que exporta collections. */
export class CollectionsValuationItems implements ValuationItems {
  constructor(
    private readonly getCollection: GetCollection,
    private readonly listItems: ListItems,
    private readonly getItem: GetItem,
    private readonly getType: Pick<GetCollectionType, 'execute'>,
  ) {}

  private estimable(typeId: string): boolean {
    const type = this.getType.execute({ typeId });
    return !type.ok || type.value.marketEstimate !== false;
  }

  async collection(
    userId: string,
    collectionId: string,
  ): Promise<Result<{ currency: string; items: readonly ValuedItem[] }, NotFoundError>> {
    const collection = await this.getCollection.execute({ userId, collectionId });
    if (!collection.ok) return collection;
    const estimable = this.estimable(collection.value.typeId);
    const items: ValuedItem[] = [];
    let after: Parameters<ListItems['execute']>[0]['after'];
    do {
      const page = await this.listItems.execute({
        userId,
        collectionId,
        filters: {},
        sort: { field: 'createdAt', direction: 'asc' },
        limit: PAGE_SIZE,
        ...(after ? { after } : {}),
      });
      if (!page.ok) break;
      items.push(...page.value.items.map((item) => toValued(item, estimable)));
      after = page.value.next ?? undefined;
    } while (after && items.length < MAX_VALUED_ITEMS);
    return ok({ currency: collection.value.currency, items: items.slice(0, MAX_VALUED_ITEMS) });
  }

  async item(
    userId: string,
    collectionId: string,
    itemId: string,
  ): Promise<Result<{ currency: string; item: ValuedItem }, NotFoundError>> {
    const collection = await this.getCollection.execute({ userId, collectionId });
    if (!collection.ok) return collection;
    const item = await this.getItem.execute({ userId, collectionId, itemId });
    if (!item.ok) return item;
    return ok({
      currency: collection.value.currency,
      item: toValued(item.value, this.estimable(collection.value.typeId)),
    });
  }
}
