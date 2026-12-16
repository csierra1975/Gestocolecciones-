import type { Routes } from '@angular/router';

/** Mis préstamos: privados, solo con sesión. */
export const LOANS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./loans.page').then((m) => m.LoansPage),
  },
];
