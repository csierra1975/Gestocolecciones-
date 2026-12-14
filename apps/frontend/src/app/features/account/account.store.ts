import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import type { CurrentUser } from '../../data-access/api/generated/models/current-user';
import { MeService } from '../../data-access/api/generated/services/me.service';

type AccountStatus = 'loading' | 'ready' | 'error';

interface AccountState {
  status: AccountStatus;
  user: CurrentUser | null;
  errorCode: string | null;
}

const initialState: AccountState = { status: 'loading', user: null, errorCode: null };

/** Datos de la cuenta autenticada (GET /me). */
export const AccountStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(MeService)) => ({
    async load(): Promise<void> {
      patchState(store, { status: 'loading', errorCode: null });
      try {
        const user = await firstValueFrom(api.getCurrentUser());
        patchState(store, { status: 'ready', user });
      } catch (error) {
        const errorCode = error instanceof ApiError ? error.code : 'unexpected_error';
        patchState(store, { status: 'error', user: null, errorCode });
      }
    },
  })),
);
