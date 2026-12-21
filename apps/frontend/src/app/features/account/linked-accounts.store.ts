import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { ApiError } from '../../core/http/api-error';
import {
  OAuthService,
  type OAuthIdentity,
  type OAuthProvider,
} from '../../data-access/auth/oauth.service';

interface LinkedAccountsState {
  status: 'loading' | 'ready' | 'error';
  /** Proveedores configurados en este despliegue. */
  providers: OAuthProvider[];
  identities: OAuthIdentity[];
  /** Proveedor con una operación en marcha (vincular o desvincular). */
  busy: OAuthProvider | null;
  /** Proveedor cuyo formulario de vinculación está abierto (pide la contraseña). */
  linking: OAuthProvider | null;
  errorCode: string | null;
  /** Se acaba de desvincular uno: para anunciarlo. */
  unlinked: boolean;
}

const initialState: LinkedAccountsState = {
  status: 'loading',
  providers: [],
  identities: [],
  busy: null,
  linking: null,
  errorCode: null,
  unlinked: false,
};

const codeOf = (error: unknown): string =>
  error instanceof ApiError ? error.code : 'unexpected_error';

/** Cuentas de login social de la pantalla de seguridad (ADR 076). */
export const LinkedAccountsStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(OAuthService)) => ({
    async load(): Promise<void> {
      patchState(store, { status: 'loading' });
      try {
        const [providers, identities] = await Promise.all([api.providers(), api.identities()]);
        patchState(store, { status: 'ready', providers, identities });
      } catch {
        patchState(store, { status: 'error' });
      }
    },
    identityOf(provider: OAuthProvider): OAuthIdentity | null {
      return store.identities().find((identity) => identity.provider === provider) ?? null;
    },
    openLink(provider: OAuthProvider): void {
      patchState(store, { linking: provider, errorCode: null, unlinked: false });
    },
    cancelLink(): void {
      patchState(store, { linking: null, errorCode: null });
    },
    /** Sale de la app hacia el proveedor; vuelve a la pantalla de seguridad al terminar. */
    async link(provider: OAuthProvider, password: string, code?: string): Promise<void> {
      patchState(store, { busy: provider, errorCode: null, unlinked: false });
      try {
        await api.startLink(provider, password, code);
      } catch (error) {
        patchState(store, { busy: null, errorCode: codeOf(error) });
      }
    },
    async unlink(provider: OAuthProvider): Promise<void> {
      patchState(store, { busy: provider, errorCode: null, unlinked: false });
      try {
        await api.unlink(provider);
        patchState(store, {
          busy: null,
          unlinked: true,
          identities: store.identities().filter((identity) => identity.provider !== provider),
        });
      } catch (error) {
        patchState(store, { busy: null, errorCode: codeOf(error) });
      }
    },
  })),
);
