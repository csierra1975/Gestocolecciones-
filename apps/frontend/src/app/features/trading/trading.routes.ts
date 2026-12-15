import type { Routes } from '@angular/router';

/** Intercambios: mis intercambios y proponer uno nuevo (`/trades/new?collection=…&item=…`). */
export const TRADING_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./trades.page').then((m) => m.TradesPage),
  },
  {
    path: 'new',
    loadComponent: () => import('./new-trade.page').then((m) => m.NewTradePage),
  },
];
