import { computed, inject } from '@angular/core';
import type { CollectionType } from '@gestocolecciones/contracts';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import type { ApiError } from '../../core/http/api-error';
import type { Collection } from '../../data-access/api/generated/models/collection';
import type { CreateItemRequest } from '../../data-access/api/generated/models/create-item-request';
import type { Item } from '../../data-access/api/generated/models/item';
import type { UpdateItemRequest } from '../../data-access/api/generated/models/update-item-request';
import {
  CollectionsApi,
  type Platform,
} from '../../data-access/collections/collections-api.service';
import { loadCollectionContext } from './collection-context';
import { toApiError } from './feedback';
import { PhotosApi } from '../../data-access/media/photos-api.service';

type Status = 'loading' | 'ready' | 'error';

interface ItemEditorState {
  status: Status;
  loadErrorCode: string | null;
  collection: Collection | null;
  type: CollectionType | null;
  platforms: Platform[];
  /** El ítem que se edita; null en el alta. */
  item: Item | null;
  saving: boolean;
  saveError: ApiError | null;
}

const initialState: ItemEditorState = {
  status: 'loading',
  loadErrorCode: null,
  collection: null,
  type: null,
  platforms: [],
  item: null,
  saving: false,
  saveError: null,
};

/** Alta manual y edición de un ítem. */
export const ItemEditorStore = signalStore(
  withState(initialState),
  withComputed(({ item }) => ({ isEdit: computed(() => item() !== null) })),
  withMethods((store, api = inject(CollectionsApi), photos = inject(PhotosApi)) => {
    async function save(request: () => Promise<Item>): Promise<Item | null> {
      patchState(store, { saving: true, saveError: null });
      try {
        const item = await request();
        patchState(store, { saving: false, item });
        return item;
      } catch (error) {
        patchState(store, { saving: false, saveError: toApiError(error) });
        return null;
      }
    }

    return {
      async load(collectionId: string, itemId: string | undefined): Promise<void> {
        patchState(store, { status: 'loading', loadErrorCode: null });
        try {
          const [context, item] = await Promise.all([
            loadCollectionContext(api, collectionId),
            itemId ? firstValueFrom(api.getItem(collectionId, itemId)) : null,
          ]);
          patchState(store, { status: 'ready', ...context, item });
        } catch (error) {
          patchState(store, { status: 'error', loadErrorCode: toApiError(error).code });
        }
      },
      create(body: CreateItemRequest): Promise<Item | null> {
        const collection = store.collection();
        if (!collection) return Promise.resolve(null);
        return save(() => firstValueFrom(api.createItem(collection.id, body)));
      },
      /**
       * Guarda en el ítem recién creado la foto de la portada con la que se identificó
       * (ADR 065). Es un extra: si falla, el ítem ya está creado y se puede subir después.
       */
      async attachPhoto(item: Item, photo: Blob): Promise<boolean> {
        try {
          await firstValueFrom(photos.upload(item.collectionId, item.id, photo));
          return true;
        } catch {
          return false;
        }
      },
      update(body: UpdateItemRequest): Promise<Item | null> {
        const item = store.item();
        if (!item) return Promise.resolve(null);
        return save(() => firstValueFrom(api.updateItem(item, body)));
      },
    };
  }),
);
