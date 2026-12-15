import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import type { CollectionStats } from '../../data-access/api/generated/models/collection-stats';
import { CollectionsApi } from '../../data-access/collections/collections-api.service';
import { loadCollectionContext, type CollectionContext } from './collection-context';
import { toApiError } from './feedback';

type Status = 'loading' | 'ready' | 'error';

interface CollectionStatsState {
  status: Status;
  loadErrorCode: string | null;
  context: CollectionContext | null;
  stats: CollectionStats | null;
}

const initialState: CollectionStatsState = {
  status: 'loading',
  loadErrorCode: null,
  context: null,
  stats: null,
};

/** Estadísticas de una colección junto con su contexto (tipo y plataformas, para las etiquetas). */
export const CollectionStatsStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(CollectionsApi)) => ({
    async load(collectionId: string): Promise<void> {
      patchState(store, { status: 'loading', loadErrorCode: null });
      try {
        const [context, stats] = await Promise.all([
          loadCollectionContext(api, collectionId),
          firstValueFrom(api.getCollectionStats(collectionId)),
        ]);
        patchState(store, { status: 'ready', context, stats });
      } catch (error) {
        patchState(store, { status: 'error', loadErrorCode: toApiError(error).code });
      }
    },
  })),
);
