import { computed, inject } from '@angular/core';
import type { CollectionType } from '@gestocolecciones/contracts';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import type { Collection } from '../../data-access/api/generated/models/collection';
import type { Item } from '../../data-access/api/generated/models/item';
import { CatalogApi, type CatalogEntry } from '../../data-access/catalog/catalog-api.service';
import {
  CollectionsApi,
  type Platform,
} from '../../data-access/collections/collections-api.service';
import { loadCollectionContext } from './collection-context';
import { toApiError } from './feedback';

type Status = 'loading' | 'ready' | 'error';

interface ItemDetailState {
  status: Status;
  errorCode: string | null;
  collection: Collection | null;
  type: CollectionType | null;
  platforms: Platform[];
  item: Item | null;
  /** Ficha compartida del catálogo si el ítem se dio de alta desde un proveedor. */
  entry: CatalogEntry | null;
  deleteErrorCode: string | null;
}

const initialState: ItemDetailState = {
  status: 'loading',
  errorCode: null,
  collection: null,
  type: null,
  platforms: [],
  item: null,
  entry: null,
  deleteErrorCode: null,
};

/** Ficha de un ítem. */
export const ItemDetailStore = signalStore(
  withState(initialState),
  withComputed(({ type, item }) => ({
    kind: computed(() => type()?.kinds.find((k) => k.kind === item()?.kind) ?? null),
  })),
  withMethods((store, api = inject(CollectionsApi), catalog = inject(CatalogApi)) => ({
    async load(collectionId: string, itemId: string): Promise<void> {
      patchState(store, { status: 'loading', errorCode: null, entry: null });
      let item: Item;
      try {
        const [context, loaded] = await Promise.all([
          loadCollectionContext(api, collectionId),
          firstValueFrom(api.getItem(collectionId, itemId)),
        ]);
        item = loaded;
        patchState(store, { status: 'ready', ...context, item });
      } catch (error) {
        patchState(store, { status: 'error', errorCode: toApiError(error).code });
        return;
      }
      // La ficha del catálogo es un complemento: si no carga, el ítem se ve igual.
      if (item.catalogEntryId) {
        try {
          const entry = await firstValueFrom(catalog.getEntry(item.catalogEntryId));
          if (store.item()?.id === item.id) patchState(store, { entry });
        } catch {
          patchState(store, { entry: null });
        }
      }
    },
    async remove(): Promise<boolean> {
      const item = store.item();
      if (!item) return false;
      patchState(store, { deleteErrorCode: null });
      try {
        await firstValueFrom(api.deleteItem(item.collectionId, item.id), {
          defaultValue: undefined,
        });
        return true;
      } catch (error) {
        patchState(store, { deleteErrorCode: toApiError(error).code });
        return false;
      }
    },
  })),
);
