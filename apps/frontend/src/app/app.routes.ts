import type { Routes } from '@angular/router';
import { authGuard, moderatorGuard, superAdminGuard } from './core/auth/auth.guards';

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
    title: 'titles.editProfile',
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
  // Enlaces para redes (ADR 061): nginx los manda a la API; si la web los recibe (p. ej. desde
  // el service worker), van directos a la vista pública.
  { path: 's/c/:collectionId', redirectTo: '/c/:collectionId' },
  { path: 's/c/:collectionId/i/:itemId', redirectTo: '/c/:collectionId/items/:itemId' },
  {
    path: 'c',
    loadChildren: () =>
      import('./features/showcase/showcase.routes').then((m) => m.SHOWCASE_ROUTES),
  },
  {
    path: 'portal',
    title: 'titles.portal',
    data: { source: 'portal' },
    loadComponent: () => import('./features/activity/activity.page').then((m) => m.ActivityPage),
  },
  {
    path: 'feed',
    title: 'titles.feed',
    canActivate: [authGuard],
    data: { source: 'feed' },
    loadComponent: () => import('./features/activity/activity.page').then((m) => m.ActivityPage),
  },
  {
    path: 'notifications/preferences',
    title: 'titles.notificationPreferences',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/notifications/notification-preferences.page').then(
        (m) => m.NotificationPreferencesPage,
      ),
  },
  {
    path: 'notifications',
    title: 'titles.notifications',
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
  {
    path: 'board',
    loadChildren: () => import('./features/board/board.routes').then((m) => m.BOARD_ROUTES),
  },
  {
    path: 'wishlist',
    canActivate: [authGuard],
    loadChildren: () =>
      import('./features/wishlist/wishlist.routes').then((m) => m.WISHLIST_ROUTES),
  },
  {
    path: 'sets',
    canActivate: [authGuard],
    loadChildren: () => import('./features/sets/sets.routes').then((m) => m.SETS_ROUTES),
  },
  {
    path: 'challenges',
    loadChildren: () =>
      import('./features/challenges/challenges.routes').then((m) => m.CHALLENGES_ROUTES),
  },
  {
    path: 'achievements',
    canActivate: [authGuard],
    loadChildren: () =>
      import('./features/achievements/achievements.routes').then((m) => m.ACHIEVEMENTS_ROUTES),
  },
  {
    path: 'loans',
    canActivate: [authGuard],
    loadChildren: () => import('./features/loans/loans.routes').then((m) => m.LOANS_ROUTES),
  },
  {
    path: 'agreements',
    canActivate: [authGuard],
    loadChildren: () =>
      import('./features/agreements/agreements.routes').then((m) => m.AGREEMENTS_ROUTES),
  },
  {
    path: 'news',
    loadChildren: () => import('./features/news/news.routes').then((m) => m.NEWS_ROUTES),
  },
  {
    path: 'trades',
    canActivate: [authGuard],
    loadChildren: () => import('./features/trading/trading.routes').then((m) => m.TRADING_ROUTES),
  },
  {
    path: 'moderation',
    canActivate: [moderatorGuard],
    loadChildren: () =>
      import('./features/moderation/moderation.routes').then((m) => m.MODERATION_ROUTES),
  },
  {
    path: 'admin/access',
    title: 'titles.access',
    canActivate: [superAdminGuard],
    loadComponent: () => import('./features/access/access.page').then((m) => m.AccessPage),
  },
  {
    path: 'guide',
    title: 'titles.guide',
    loadComponent: () => import('./features/guide/guide.page').then((m) => m.GuidePage),
  },
  {
    path: 'rules',
    title: 'titles.rules',
    loadComponent: () => import('./features/rules/rules.page').then((m) => m.RulesPage),
  },
  { path: '**', redirectTo: '' },
];
