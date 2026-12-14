import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import type { Collection } from '../../data-access/api/generated/models/collection';
import { CollectionsApi } from '../../data-access/collections/collections-api.service';
import { toApiError } from './feedback';

type Status = 'loading' | 'ready' | 'error';

interface CollectionsListState {
  status: Status;
  collections: Collection[];
  errorCode: string | null;
  /** Error al borrar: la lista sigue visible. */
  deleteErrorCode: string | null;
}

const initialState: CollectionsListState = {
  status: 'loading',
  collections: [],
  errorCode: null,
  deleteErrorCode: null,
};

/** Colecciones del usuario. */
export const CollectionsListStore = signalStore(
  withState(initialState),
  withComputed(({ status, collections }) => ({
    isEmpty: computed(() => status() === 'ready' && collections().length === 0),
  })),
  withMethods((store, api = inject(CollectionsApi)) => ({
    async load(): Promise<void> {
      patchState(store, { status: 'loading', errorCode: null });
      try {
        const collections = await firstValueFrom(api.listCollections());
        patchState(store, { status: 'ready', collections });
      } catch (error) {
        patchState(store, { status: 'error', errorCode: toApiError(error).code });
      }
    },
    async remove(collectionId: string): Promise<boolean> {
      patchState(store, { deleteErrorCode: null });
      try {
        await firstValueFrom(api.deleteCollection(collectionId), { defaultValue: undefined });
        patchState(store, {
          collections: store.collections().filter((c) => c.id !== collectionId),
        });
        return true;
      } catch (error) {
        patchState(store, { deleteErrorCode: toApiError(error).code });
        return false;
      }
    },
  })),
);
