import { computed, inject } from '@angular/core';
import type { CollectionType } from '@gestocolecciones/contracts';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import type { Collection } from '../../data-access/api/generated/models/collection';
import type { Item } from '../../data-access/api/generated/models/item';
import {
  CollectionsApi,
  type ItemQuery,
  type Platform,
} from '../../data-access/collections/collections-api.service';
import { loadCollectionContext } from './collection-context';
import { toApiError } from './feedback';

type Status = 'loading' | 'ready' | 'error';

interface CollectionItemsState {
  status: Status;
  errorCode: string | null;
  collection: Collection | null;
  type: CollectionType | null;
  platforms: Platform[];
  query: ItemQuery;
  /** Estado de la página de ítems, aparte del de la colección. */
  itemsStatus: Status;
  items: Item[];
  nextCursor: string | null;
  loadingMore: boolean;
}

const initialState: CollectionItemsState = {
  status: 'loading',
  errorCode: null,
  collection: null,
  type: null,
  platforms: [],
  query: {},
  itemsStatus: 'loading',
  items: [],
  nextCursor: null,
  loadingMore: false,
};

export const DEFAULT_SORT = { sort: 'createdAt', order: 'desc' } as const;

const isFiltered = (query: ItemQuery): boolean =>
  Boolean(
    query.q?.trim() ||
    query.kind ||
    query.platform ||
    query.status ||
    Object.values(query.attributes ?? {}).some(Boolean) ||
    Object.values(query.customValues ?? {}).some(Boolean),
  );

/**
 * Una colección con su listado de ítems. Cada búsqueda descarta la respuesta de la anterior
 * si llega tarde, para que la lista siempre corresponda a los filtros visibles.
 */
export const CollectionItemsStore = signalStore(
  withState(initialState),
  withComputed(({ query, items, itemsStatus, nextCursor, platforms }) => ({
    filtered: computed(() => isFiltered(query())),
    isEmpty: computed(() => itemsStatus() === 'ready' && items().length === 0),
    hasMore: computed(() => nextCursor() !== null),
    platformNames: computed(() => new Map(platforms().map((p) => [p.id, p.name]))),
  })),
  withMethods((store, api = inject(CollectionsApi)) => {
    let request = 0;

    async function fetchPage(cursor?: string): Promise<void> {
      const collection = store.collection();
      if (!collection) return;
      const current = ++request;
      try {
        const page = await firstValueFrom(api.listItems(collection.id, store.query(), cursor));
        if (current !== request) return;
        patchState(store, {
          itemsStatus: 'ready',
          items: cursor ? [...store.items(), ...page.items] : page.items,
          nextCursor: page.nextCursor,
          loadingMore: false,
        });
      } catch (error) {
        if (current !== request) return;
        patchState(store, {
          itemsStatus: cursor ? 'ready' : 'error',
          errorCode: toApiError(error).code,
          loadingMore: false,
        });
      }
    }

    return {
      async load(collectionId: string): Promise<void> {
        patchState(store, { status: 'loading', errorCode: null, itemsStatus: 'loading' });
        try {
          const context = await loadCollectionContext(api, collectionId);
          patchState(store, { status: 'ready', ...context });
        } catch (error) {
          patchState(store, { status: 'error', errorCode: toApiError(error).code });
          return;
        }
        await fetchPage();
      },
      async search(query: ItemQuery): Promise<void> {
        patchState(store, { query, itemsStatus: 'loading', errorCode: null, nextCursor: null });
        await fetchPage();
      },
      async reloadItems(): Promise<void> {
        patchState(store, { itemsStatus: 'loading', errorCode: null });
        await fetchPage();
      },
      async loadMore(): Promise<void> {
        const cursor = store.nextCursor();
        if (!cursor || store.loadingMore()) return;
        patchState(store, { loadingMore: true, errorCode: null });
        await fetchPage(cursor);
      },
    };
  }),
);
