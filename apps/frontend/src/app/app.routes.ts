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
    path: 'account/profile',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/profiles/profile-edit.page').then((m) => m.ProfileEditPage),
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
  {
    path: 'u',
    loadChildren: () =>
      import('./features/profiles/profiles.routes').then((m) => m.PUBLIC_PROFILE_ROUTES),
  },
  {
    path: 'c',
    loadChildren: () =>
      import('./features/showcase/showcase.routes').then((m) => m.SHOWCASE_ROUTES),
  },
  {
    path: 'portal',
    data: { source: 'portal' },
    loadComponent: () => import('./features/activity/activity.page').then((m) => m.ActivityPage),
  },
  {
    path: 'feed',
    canActivate: [authGuard],
    data: { source: 'feed' },
    loadComponent: () => import('./features/activity/activity.page').then((m) => m.ActivityPage),
  },
  {
    path: 'notifications',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/notifications/notifications.page').then((m) => m.NotificationsPage),
  },
  {
    path: 'messages',
    canActivate: [authGuard],
    loadChildren: () =>
      import('./features/messaging/messaging.routes').then((m) => m.MESSAGING_ROUTES),
  },
  { path: '**', redirectTo: '' },
];
