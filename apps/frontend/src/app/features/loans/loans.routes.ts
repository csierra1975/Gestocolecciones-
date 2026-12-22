import type { Routes } from '@angular/router';

/** Mis préstamos: privados, solo con sesión. */
export const LOANS_ROUTES: Routes = [
  {
    path: '',
    title: 'titles.loans',
    loadComponent: () => import('./loans.page').then((m) => m.LoansPage),
  },
];
