import type { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guards';

/** Cada feature se carga de forma diferida. */
export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadChildren: () => import('./features/home/home.routes').then((m) => m.HOME_ROUTES),
  },
  {
    path: 'auth',
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.AUTH_ROUTES),
  },
  {
    path: 'account',
    canActivate: [authGuard],
    loadChildren: () => import('./features/account/account.routes').then((m) => m.ACCOUNT_ROUTES),
  },
  {
    path: 'collections',
    canActivate: [authGuard],
    loadChildren: () =>
      import('./features/collections/collections.routes').then((m) => m.COLLECTIONS_ROUTES),
  },
  { path: '**', redirectTo: '' },
];
