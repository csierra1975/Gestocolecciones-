import type { Routes } from '@angular/router';

/** Mi lista de deseos: privada, solo con sesión. */
export const WISHLIST_ROUTES: Routes = [
  {
    path: '',
    title: 'titles.wishlist',
    loadComponent: () => import('./wishlist.page').then((m) => m.WishlistPage),
  },
];
