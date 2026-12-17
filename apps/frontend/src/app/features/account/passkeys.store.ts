import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { ApiError } from '../../core/http/api-error';
import { PasskeysService, type Passkey } from '../../data-access/auth/passkeys.service';

interface PasskeysState {
  status: 'loading' | 'ready' | 'error';
  passkeys: Passkey[];
  /** Formulario de alta abierto (pide contraseña y nombre). */
  adding: boolean;
  pending: boolean;
  /** Passkey que se está borrando. */
  removing: string | null;
  errorCode: string | null;
  /** Se acaba de añadir una: para anunciarlo. */
  added: boolean;
}

const initialState: PasskeysState = {
  status: 'loading',
  passkeys: [],
  adding: false,
  pending: false,
  removing: null,
  errorCode: null,
  added: false,
};

const codeOf = (error: unknown): string =>
  error instanceof ApiError ? error.code : 'unexpected_error';

/** Passkeys de la cuenta en la pantalla de seguridad (ADR 064). */
export const PasskeysStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(PasskeysService)) => {
    async function load(): Promise<void> {
      patchState(store, { status: 'loading' });
      try {
        patchState(store, { status: 'ready', passkeys: await api.list() });
      } catch {
        patchState(store, { status: 'error' });
      }
    }

    return {
      load,
      supported: () => api.supported(),
      openAdd(): void {
        patchState(store, { adding: true, errorCode: null, added: false });
      },
      cancelAdd(): void {
        patchState(store, { adding: false, errorCode: null });
      },
      async add(password: string, name: string, code?: string): Promise<boolean> {
        patchState(store, { pending: true, errorCode: null, added: false });
        try {
          const passkey = await api.add(password, name, code);
          patchState(store, {
            pending: false,
            adding: false,
            added: true,
            passkeys: [...store.passkeys(), passkey],
          });
          return true;
        } catch (error) {
          patchState(store, { pending: false, errorCode: codeOf(error) });
          return false;
        }
      },
      async remove(id: string): Promise<void> {
        patchState(store, { removing: id, errorCode: null, added: false });
        try {
          await api.remove(id);
          patchState(store, {
            removing: null,
            passkeys: store.passkeys().filter((passkey) => passkey.id !== id),
          });
        } catch (error) {
          patchState(store, { removing: null, errorCode: codeOf(error) });
        }
      },
    };
  }),
);
