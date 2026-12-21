import type { Routes } from '@angular/router';

/** Acuerdos: mis acuerdos y registrar uno nuevo (`/agreements/new`). Solo con sesión. */
export const AGREEMENTS_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./agreements.page').then((m) => m.AgreementsPage),
  },
  {
    path: 'new',
    loadComponent: () => import('./new-agreement.page').then((m) => m.NewAgreementPage),
  },
];
