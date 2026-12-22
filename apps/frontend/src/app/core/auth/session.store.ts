import { computed } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import type { CurrentUser, SessionResponse } from '@gestocolecciones/contracts';

/** `unknown` hasta intentar restaurar la sesión al arrancar con la cookie de refresco. */
export type SessionStatus = 'unknown' | 'authenticated' | 'anonymous';

interface SessionState {
  status: SessionStatus;
  /** Token de acceso: solo en memoria, nunca en localStorage ni sessionStorage. */
  accessToken: string | null;
  expiresAt: string | null;
  user: CurrentUser | null;
}

/** `true` si el rol es uno de los pedidos o el de súper administrador. */
export function hasRole(
  role: CurrentUser['role'] | undefined,
  ...required: CurrentUser['role'][]
): boolean {
  return role !== undefined && (role === 'superadmin' || required.includes(role));
}

const initialState: SessionState = {
  status: 'unknown',
  accessToken: null,
  expiresAt: null,
  user: null,
};

/** Sesión del usuario (estado global). No hace peticiones: las hace data-access. */
export const SessionStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed(({ status, user }) => ({
    isAuthenticated: computed(() => status() === 'authenticated'),
    email: computed(() => user()?.email ?? null),
    // El súper administrador puede todo lo de los demás roles (ADR 090).
    isModerator: computed(() => hasRole(user()?.role, 'moderator', 'admin')),
    isAdmin: computed(() => hasRole(user()?.role, 'admin')),
    isSuperAdmin: computed(() => user()?.role === 'superadmin'),
  })),
  withMethods((store) => ({
    start(session: SessionResponse): void {
      patchState(store, {
        status: 'authenticated',
        accessToken: session.accessToken,
        expiresAt: session.expiresAt,
        user: session.user,
      });
    },
    clear(): void {
      patchState(store, { ...initialState, status: 'anonymous' });
    },
  })),
);
