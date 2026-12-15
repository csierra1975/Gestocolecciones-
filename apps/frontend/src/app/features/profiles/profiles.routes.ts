import type { Routes } from '@angular/router';

/** Perfiles públicos: `/u/:handle`, sin cuenta. */
export const PUBLIC_PROFILE_ROUTES: Routes = [
  {
    path: ':handle',
    loadComponent: () => import('./public-profile.page').then((m) => m.PublicProfilePage),
  },
];
