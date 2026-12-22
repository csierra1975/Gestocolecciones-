import type { Routes } from '@angular/router';
import { AccountPage } from './account.page';

export const ACCOUNT_ROUTES: Routes = [
  { path: '', title: 'titles.account', component: AccountPage },
  {
    path: 'security',
    title: 'titles.security',
    loadComponent: () => import('./security.page').then((m) => m.SecurityPage),
  },
  {
    path: 'blocks',
    title: 'titles.blocks',
    loadComponent: () => import('./blocks.page').then((m) => m.BlocksPage),
  },
];
