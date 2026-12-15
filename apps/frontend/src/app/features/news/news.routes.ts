import type { Routes } from '@angular/router';
import { adminGuard } from '../../core/auth/auth.guards';

/** Noticias: la lista es pública; las fuentes solo las gestiona la administración. */
export const NEWS_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./news.page').then((m) => m.NewsPage),
  },
  {
    path: 'sources',
    canActivate: [adminGuard],
    loadComponent: () => import('./news-sources.page').then((m) => m.NewsSourcesPage),
  },
];
