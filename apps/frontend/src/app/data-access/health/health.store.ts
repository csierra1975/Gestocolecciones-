import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import { HealthService } from '../api/generated/services/health.service';

export type BackendStatus = 'idle' | 'loading' | 'up' | 'down';

interface HealthState {
  status: BackendStatus;
  version: string | null;
  errorCode: string | null;
}

const initialState: HealthState = { status: 'idle', version: null, errorCode: null };

/** Store de la conexión con el backend. Los componentes leen señales; nunca llaman a HttpClient. */
export const HealthStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed(({ status }) => ({
    isUp: computed(() => status() === 'up'),
  })),
  withMethods((store, api = inject(HealthService)) => ({
    async check(): Promise<void> {
      patchState(store, { status: 'loading', errorCode: null });
      try {
        const liveness = await firstValueFrom(api.getLiveness());
        patchState(store, { status: 'up', version: liveness.version });
      } catch (error) {
        const errorCode = error instanceof ApiError ? error.code : 'unexpected_error';
        patchState(store, { status: 'down', version: null, errorCode });
      }
    },
  })),
);
