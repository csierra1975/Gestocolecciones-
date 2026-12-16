import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom, type Observable } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import {
  TwoFactorApi,
  type TotpSetupResponse,
  type TwoFactorStatus,
} from '../../data-access/auth/two-factor-api.service';

/**
 * Paso en el que está la persona: nada abierto, el alta (contraseña, escanear, guardar los
 * códigos) o una acción que pide un código (desactivar o renovar los códigos).
 */
export type TwoFactorStep = 'idle' | 'password' | 'scan' | 'codes' | 'disable' | 'regenerate';

/** Por debajo de esto se avisa de que quedan pocos códigos de recuperación. */
export const LOW_RECOVERY_CODES = 3;

interface TwoFactorState {
  status: 'loading' | 'ready' | 'error';
  twoFactor: TwoFactorStatus | null;
  step: TwoFactorStep;
  setup: TotpSetupResponse | null;
  recoveryCodes: string[] | null;
  pending: boolean;
  error: ApiError | null;
}

const initialState: TwoFactorState = {
  status: 'loading',
  twoFactor: null,
  step: 'idle',
  setup: null,
  recoveryCodes: null,
  pending: false,
  error: null,
};

/** Estado de la pantalla de seguridad. Los componentes nunca llaman a la API. */
export const TwoFactorStore = signalStore(
  withState(initialState),
  withComputed(({ twoFactor, error }) => ({
    enabled: computed(() => twoFactor()?.totpEnabled ?? false),
    lowOnCodes: computed(() => {
      const status = twoFactor();
      return status !== null && status.totpEnabled
        ? status.recoveryCodesRemaining <= LOW_RECOVERY_CODES
        : false;
    }),
    errorCode: computed(() => error()?.code ?? null),
  })),
  withMethods((store, api = inject(TwoFactorApi)) => {
    /** Lanza una acción; si falla, deja el error a la vista y devuelve null. */
    async function attempt<T>(request: () => Observable<T>): Promise<{ value: T } | null> {
      patchState(store, { pending: true, error: null });
      try {
        const value = await firstValueFrom(request());
        patchState(store, { pending: false });
        return { value };
      } catch (error) {
        const apiError = error instanceof ApiError ? error : new ApiError(0, 'unexpected_error');
        patchState(store, { pending: false, error: apiError });
        return null;
      }
    }

    async function load(): Promise<void> {
      patchState(store, { status: 'loading', error: null });
      try {
        const twoFactor = await firstValueFrom(api.status());
        patchState(store, { status: 'ready', twoFactor });
      } catch {
        patchState(store, { status: 'error' });
      }
    }

    return {
      load,
      open(step: 'password' | 'disable' | 'regenerate'): void {
        patchState(store, { step, error: null });
      },
      cancel(): void {
        patchState(store, { step: 'idle', setup: null, error: null });
      },
      async startSetup(password: string): Promise<void> {
        const result = await attempt(() => api.startSetup(password));
        if (result) {
          patchState(store, { step: 'scan', setup: result.value });
        }
      },
      async confirmSetup(code: string): Promise<boolean> {
        const result = await attempt(() => api.confirmSetup(code));
        if (!result) {
          return false;
        }
        patchState(store, {
          step: 'codes',
          setup: null,
          recoveryCodes: result.value.recoveryCodes,
        });
        return true;
      },
      async regenerate(code: string): Promise<boolean> {
        const result = await attempt(() => api.regenerateRecoveryCodes(code));
        if (!result) {
          return false;
        }
        patchState(store, { step: 'codes', recoveryCodes: result.value.recoveryCodes });
        return true;
      },
      async disable(code: string): Promise<boolean> {
        if ((await attempt(() => api.disable(code))) === null) {
          return false;
        }
        patchState(store, { step: 'idle' });
        await load();
        return true;
      },
      /** La persona ha guardado los códigos: se olvidan y se vuelve al estado. */
      async finishCodes(): Promise<void> {
        patchState(store, { step: 'idle', recoveryCodes: null });
        await load();
      },
    };
  }),
);
