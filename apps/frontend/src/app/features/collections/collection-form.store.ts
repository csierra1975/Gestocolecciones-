import { computed, inject } from '@angular/core';
import type { CollectionType, CollectionVisibility } from '@gestocolecciones/contracts';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import type { ApiError } from '../../core/http/api-error';
import type { Collection } from '../../data-access/api/generated/models/collection';
import { CollectionsApi } from '../../data-access/collections/collections-api.service';
import { toApiError } from './feedback';

type Status = 'loading' | 'ready' | 'error';

export interface CollectionFormValue {
  readonly typeId: string;
  readonly name: string;
  readonly description: string | null;
  readonly currency: string;
  /** Solo al editar: las colecciones nuevas nacen privadas. */
  readonly visibility?: CollectionVisibility;
}

interface CollectionFormState {
  status: Status;
  loadErrorCode: string | null;
  types: CollectionType[];
  /** La colección que se edita; null en el alta. */
  collection: Collection | null;
  saving: boolean;
  saveError: ApiError | null;
}

const initialState: CollectionFormState = {
  status: 'loading',
  loadErrorCode: null,
  types: [],
  collection: null,
  saving: false,
  saveError: null,
};

/** Alta y edición de una colección. */
export const CollectionFormStore = signalStore(
  withState(initialState),
  withComputed(({ collection }) => ({ isEdit: computed(() => collection() !== null) })),
  withMethods((store, api = inject(CollectionsApi)) => ({
    async load(collectionId: string | undefined): Promise<void> {
      patchState(store, { status: 'loading', loadErrorCode: null });
      try {
        const [types, collection] = await Promise.all([
          firstValueFrom(api.listCollectionTypes()),
          collectionId ? firstValueFrom(api.getCollection(collectionId)) : null,
        ]);
        patchState(store, { status: 'ready', types, collection });
      } catch (error) {
        patchState(store, { status: 'error', loadErrorCode: toApiError(error).code });
      }
    },
    /** Guarda y devuelve la colección, o null si falla (el error queda en `saveError`). */
    async save(value: CollectionFormValue): Promise<Collection | null> {
      patchState(store, { saving: true, saveError: null });
      const current = store.collection();
      try {
        const saved = await firstValueFrom(
          current
            ? api.updateCollection(current, {
                name: value.name,
                description: value.description,
                currency: value.currency,
                ...(value.visibility ? { visibility: value.visibility } : {}),
              })
            : api.createCollection({
                typeId: value.typeId,
                name: value.name,
                description: value.description,
                currency: value.currency,
              }),
        );
        patchState(store, { saving: false, collection: saved });
        return saved;
      } catch (error) {
        patchState(store, { saving: false, saveError: toApiError(error) });
        return null;
      }
    },
  })),
);
