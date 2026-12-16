import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { CollectionValueHistory } from '../api/generated/models/collection-value-history';
import type { ItemMarketValue } from '../api/generated/models/item-market-value';
import { ValuationService } from '../api/generated/services/valuation.service';

export type { CollectionValueHistory, ItemMarketValue };
export type MarketEstimate = NonNullable<ItemMarketValue['estimate']>;
export type ValuePoint = CollectionValueHistory['points'][number];

/** Valor de mercado estimado (ADR 062) sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class ValuationApi {
  private readonly valuation = inject(ValuationService);

  itemValue(collectionId: string, itemId: string): Observable<ItemMarketValue> {
    return this.valuation.getItemMarketValue({ collectionId, itemId });
  }

  collectionHistory(collectionId: string): Observable<CollectionValueHistory> {
    return this.valuation.getCollectionValueHistory({ collectionId });
  }
}
