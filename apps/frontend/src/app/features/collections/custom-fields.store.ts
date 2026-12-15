import { inject } from '@angular/core';
import type { CollectionType } from '@gestocolecciones/contracts';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import type { ApiError } from '../../core/http/api-error';
import type { Collection } from '../../data-access/api/generated/models/collection';
import type { UpdateCustomFieldsRequest } from '../../data-access/api/generated/models/update-custom-fields-request';
import { CollectionsApi } from '../../data-access/collections/collections-api.service';
import { toApiError } from './feedback';

type Status = 'loading' | 'ready' | 'error';

interface CustomFieldsState {
  status: Status;
  loadErrorCode: string | null;
  collection: Collection | null;
  type: CollectionType | null;
  saving: boolean;
  saveError: ApiError | null;
}

const initialState: CustomFieldsState = {
  status: 'loading',
  loadErrorCode: null,
  collection: null,
  type: null,
  saving: false,
  saveError: null,
};

/** Campos propios de una colección: la colección, su tipo (con las plantillas) y el guardado. */
export const CustomFieldsStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(CollectionsApi)) => ({
    async load(collectionId: string): Promise<void> {
      patchState(store, { status: 'loading', loadErrorCode: null, saveError: null });
      try {
        const collection = await firstValueFrom(api.getCollection(collectionId));
        const type = await firstValueFrom(api.getCollectionType(collection.typeId));
        patchState(store, { status: 'ready', collection, type });
      } catch (error) {
        patchState(store, { status: 'error', loadErrorCode: toApiError(error).code });
      }
    },
    clearSaveError(): void {
      patchState(store, { saveError: null });
    },
    /** Guarda la lista completa; devuelve la colección o null (el error queda en `saveError`). */
    async save(body: UpdateCustomFieldsRequest): Promise<Collection | null> {
      const current = store.collection();
      if (!current) return null;
      patchState(store, { saving: true, saveError: null });
      try {
        const collection = await firstValueFrom(api.updateCustomFields(current, body));
        patchState(store, { saving: false, collection });
        return collection;
      } catch (error) {
        patchState(store, { saving: false, saveError: toApiError(error) });
        return null;
      }
    },
  })),
);
