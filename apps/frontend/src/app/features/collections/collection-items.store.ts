import { computed, inject } from '@angular/core';
import type { CollectionType } from '@gestocolecciones/contracts';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import type { Collection } from '../../data-access/api/generated/models/collection';
import {
  CollectionsApi,
  type ItemQuery,
  type Platform,
} from '../../data-access/collections/collections-api.service';
import { loadCollectionContext } from './collection-context';
import {
  arrangementFor,
  sectionsOf,
  traitsOf,
  type ItemArrangement,
  type ItemGroup,
  type ListedItem,
} from './collection-view-model';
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
  items: ListedItem[];
  /** Todos los grupos del listado, también los que aún no se han cargado. */
  groups: ItemGroup[];
  nextCursor: string | null;
  loadingMore: boolean;
  renewingLink: boolean;
  /** Resultado del último cambio de enlace secreto. */
  linkRenewed: boolean;
  linkErrorCode: string | null;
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
  groups: [],
  nextCursor: null,
  loadingMore: false,
  renewingLink: false,
  linkRenewed: false,
  linkErrorCode: null,
};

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
  withComputed(({ query, items, groups, itemsStatus, nextCursor, platforms, type }) => ({
    filtered: computed(() => isFiltered(query())),
    isEmpty: computed(() => itemsStatus() === 'ready' && items().length === 0),
    sections: computed(() => sectionsOf(items(), groups())),
    traits: computed(() => traitsOf(type())),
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
          groups: page.groups,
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

    /** Con ítems a la vista se quedan hasta que llegan los nuevos: sin esqueleto ni saltos. */
    const whileReloading = (): 'ready' | 'loading' => (store.items().length ? 'ready' : 'loading');

    return {
      /** `arrangement` es el orden y el grupo que se recuerdan de la última vez. */
      async load(collectionId: string, arrangement: ItemArrangement = {}): Promise<void> {
        patchState(store, { status: 'loading', errorCode: null, itemsStatus: 'loading' });
        try {
          const context = await loadCollectionContext(api, collectionId);
          patchState(store, {
            status: 'ready',
            ...context,
            query: arrangementFor(arrangement, context.type),
          });
        } catch (error) {
          patchState(store, { status: 'error', errorCode: toApiError(error).code });
          return;
        }
        await fetchPage();
      },
      async renewShareLink(): Promise<void> {
        const collection = store.collection();
        if (!collection || store.renewingLink()) return;
        patchState(store, { renewingLink: true, linkRenewed: false, linkErrorCode: null });
        try {
          const renewed = await firstValueFrom(api.renewShareLink(collection));
          patchState(store, { collection: renewed, renewingLink: false, linkRenewed: true });
        } catch (error) {
          patchState(store, { renewingLink: false, linkErrorCode: toApiError(error).code });
        }
      },
      async search(query: ItemQuery): Promise<void> {
        patchState(store, {
          query,
          itemsStatus: whileReloading(),
          errorCode: null,
          nextCursor: null,
        });
        await fetchPage();
      },
      async reloadItems(): Promise<void> {
        patchState(store, { itemsStatus: whileReloading(), errorCode: null });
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
