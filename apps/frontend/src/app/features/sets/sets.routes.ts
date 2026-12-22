import type { Routes } from '@angular/router';

/** Mis sets por completar: privados, solo con sesión. */
export const SETS_ROUTES: Routes = [
  {
    path: '',
    title: 'titles.sets',
    loadComponent: () => import('./sets.page').then((m) => m.SetsPage),
  },
];
