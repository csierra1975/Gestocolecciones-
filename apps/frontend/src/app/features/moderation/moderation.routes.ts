import type { Routes } from '@angular/router';

export const MODERATION_ROUTES: Routes = [
  {
    path: '',
    title: 'titles.moderation',
    loadComponent: () => import('./moderation.page').then((m) => m.ModerationPage),
  },
];
