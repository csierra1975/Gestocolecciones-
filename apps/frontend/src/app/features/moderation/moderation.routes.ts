import type { Routes } from '@angular/router';

export const MODERATION_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./moderation.page').then((m) => m.ModerationPage),
  },
];
