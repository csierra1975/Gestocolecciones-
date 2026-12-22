import type { Routes } from '@angular/router';

/** Perfiles públicos (`/u/:handle`) y sus seguidores y seguidos, sin cuenta. */
export const PUBLIC_PROFILE_ROUTES: Routes = [
  {
    path: ':handle',
    title: 'titles.profile',
    loadComponent: () => import('./public-profile.page').then((m) => m.PublicProfilePage),
  },
  {
    path: ':handle/followers',
    title: 'titles.followers',
    data: { direction: 'followers' },
    loadComponent: () => import('./follow-list.page').then((m) => m.FollowListPage),
  },
  {
    path: ':handle/following',
    title: 'titles.following',
    data: { direction: 'following' },
    loadComponent: () => import('./follow-list.page').then((m) => m.FollowListPage),
  },
];
