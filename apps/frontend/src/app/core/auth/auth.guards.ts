import { inject } from '@angular/core';
import { Router, type CanActivateFn, type UrlTree } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionRenewal } from './session-renewal';
import { SessionStore } from './session.store';

/** Espera a saber si hay sesión: si se está restaurando, a que termine. */
async function isAuthenticated(): Promise<boolean> {
  const session = inject(SessionStore);
  const renewal = inject(SessionRenewal);
  if (session.status() === 'unknown') {
    await firstValueFrom(renewal.restore());
  }
  return session.isAuthenticated();
}

/** Zonas autenticadas: sin sesión, al login con la URL de vuelta. */
export const authGuard: CanActivateFn = async (_route, state): Promise<boolean | UrlTree> => {
  const router = inject(Router);
  return (
    (await isAuthenticated()) ||
    router.createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url } })
  );
};

/** Login y registro: con la sesión abierta no tienen sentido. */
export const guestGuard: CanActivateFn = async (): Promise<boolean | UrlTree> => {
  const router = inject(Router);
  return !(await isAuthenticated()) || router.createUrlTree(['/']);
};
