import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { PublicCollection } from '../api/generated/models/public-collection';
import type { PublicCollectionList } from '../api/generated/models/public-collection-list';
import type { PublicItem } from '../api/generated/models/public-item';
import type { PublicItemPage } from '../api/generated/models/public-item-page';
import { ShowcaseService } from '../api/generated/services/showcase.service';

export type { PublicCollection, PublicCollectionList, PublicItem, PublicItemPage };

export const PUBLIC_ITEMS_PAGE_SIZE = 24;

/** Vistas públicas de colecciones e ítems (sin cuenta) sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class ShowcaseApi {
  private readonly showcase = inject(ShowcaseService);

  profileCollections(handle: string): Observable<PublicCollectionList> {
    return this.showcase.listProfileCollections({ handle });
  }

  collection(collectionId: string): Observable<PublicCollection> {
    return this.showcase.getPublicCollection({ collectionId });
  }

  items(collectionId: string, cursor?: string): Observable<PublicItemPage> {
    return this.showcase.listPublicItems({
      collectionId,
      limit: PUBLIC_ITEMS_PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
    });
  }

  item(collectionId: string, itemId: string): Observable<PublicItem> {
    return this.showcase.getPublicItem({ collectionId, itemId });
  }
}
