import type { Routes } from '@angular/router';

/** Acuerdos: mis acuerdos y registrar uno nuevo (`/agreements/new`). Solo con sesión. */
export const AGREEMENTS_ROUTES: Routes = [
  {
    path: '',
    title: 'titles.agreements',
    pathMatch: 'full',
    loadComponent: () => import('./agreements.page').then((m) => m.AgreementsPage),
  },
  {
    path: 'new',
    title: 'titles.newAgreement',
    loadComponent: () => import('./new-agreement.page').then((m) => m.NewAgreementPage),
  },
];
