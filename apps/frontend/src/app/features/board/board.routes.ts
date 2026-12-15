import type { Routes } from '@angular/router';
import { authGuard } from '../../core/auth/auth.guards';

/** Tablón: lo público es de todos; publicar y mis anuncios piden sesión. */
export const BOARD_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./board.page').then((m) => m.BoardPage),
  },
  {
    path: 'mine',
    canActivate: [authGuard],
    data: { mine: true },
    loadComponent: () => import('./board.page').then((m) => m.BoardPage),
  },
  {
    path: 'new',
    canActivate: [authGuard],
    loadComponent: () => import('./new-ad.page').then((m) => m.NewAdPage),
  },
];
