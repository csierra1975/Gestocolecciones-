import type { Routes } from '@angular/router';
import { AccountPage } from './account.page';

export const ACCOUNT_ROUTES: Routes = [
  { path: '', component: AccountPage },
  {
    path: 'security',
    loadComponent: () => import('./security.page').then((m) => m.SecurityPage),
  },
  {
    path: 'blocks',
    loadComponent: () => import('./blocks.page').then((m) => m.BlocksPage),
  },
];
