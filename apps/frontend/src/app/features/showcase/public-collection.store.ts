import { computed, inject } from '@angular/core';
import type { CollectionType } from '@gestocolecciones/contracts';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  CollectionsApi,
  type Platform,
} from '../../data-access/collections/collections-api.service';
import {
  ShowcaseApi,
  type PublicCollection,
  type PublicItem,
} from '../../data-access/showcase/showcase-api.service';
import { toApiError } from './showcase-feedback';

type Status = 'loading' | 'ready' | 'error';

interface PublicCollectionState {
  status: Status;
  errorCode: string | null;
  collection: PublicCollection | null;
  type: CollectionType | null;
  platforms: Platform[];
  items: PublicItem[];
  nextCursor: string | null;
  loadingMore: boolean;
  loadMoreFailed: boolean;
}

const initialState: PublicCollectionState = {
  status: 'loading',
  errorCode: null,
  collection: null,
  type: null,
  platforms: [],
  items: [],
  nextCursor: null,
  loadingMore: false,
  loadMoreFailed: false,
};

/** Colección compartida (por enlace o pública) con sus ítems visibles, para cualquiera. */
export const PublicCollectionStore = signalStore(
  withState(initialState),
  withComputed(({ items, nextCursor, platforms, type }) => ({
    hasMore: computed(() => nextCursor() !== null),
    isEmpty: computed(() => items().length === 0),
    platformNames: computed(() => new Map(platforms().map((p) => [p.id, p.name]))),
    kinds: computed(() => type()?.kinds ?? []),
  })),
  withMethods((store, showcase = inject(ShowcaseApi), collections = inject(CollectionsApi)) => ({
    async load(collectionId: string): Promise<void> {
      patchState(store, { ...initialState });
      try {
        const [collection, page, platforms] = await Promise.all([
          firstValueFrom(showcase.collection(collectionId)),
          firstValueFrom(showcase.items(collectionId)),
          firstValueFrom(collections.listPlatforms()),
        ]);
        const type = await firstValueFrom(collections.getCollectionType(collection.typeId));
        patchState(store, {
          status: 'ready',
          collection,
          type,
          platforms,
          items: page.items,
          nextCursor: page.nextCursor,
        });
      } catch (error) {
        patchState(store, { status: 'error', errorCode: toApiError(error).code });
      }
    },
    async loadMore(): Promise<void> {
      const collection = store.collection();
      const cursor = store.nextCursor();
      if (!collection || !cursor || store.loadingMore()) return;
      patchState(store, { loadingMore: true, loadMoreFailed: false });
      try {
        const page = await firstValueFrom(showcase.items(collection.id, cursor));
        patchState(store, {
          items: [...store.items(), ...page.items],
          nextCursor: page.nextCursor,
          loadingMore: false,
        });
      } catch {
        patchState(store, { loadingMore: false, loadMoreFailed: true });
      }
    },
  })),
);
