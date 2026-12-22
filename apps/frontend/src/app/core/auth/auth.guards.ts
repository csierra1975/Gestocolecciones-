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

/** Cola de moderación: moderación y administración. El servidor lo vuelve a comprobar en cada petición. */
export const moderatorGuard: CanActivateFn = async (_route, state): Promise<boolean | UrlTree> => {
  const router = inject(Router);
  const session = inject(SessionStore);
  if (!(await isAuthenticated())) {
    return router.createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url } });
  }
  return session.isModerator() || router.createUrlTree(['/']);
};

/** Gestión de fuentes de noticias: administración. El servidor lo vuelve a comprobar en cada petición. */
export const adminGuard: CanActivateFn = async (_route, state): Promise<boolean | UrlTree> => {
  const router = inject(Router);
  const session = inject(SessionStore);
  if (!(await isAuthenticated())) {
    return router.createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url } });
  }
  return session.isAdmin() || router.createUrlTree(['/']);
};

/** Permisos: solo el súper administrador. El servidor lo vuelve a comprobar en cada petición. */
export const superAdminGuard: CanActivateFn = async (_route, state): Promise<boolean | UrlTree> => {
  const router = inject(Router);
  const session = inject(SessionStore);
  if (!(await isAuthenticated())) {
    return router.createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url } });
  }
  return session.isSuperAdmin() || router.createUrlTree(['/']);
};
