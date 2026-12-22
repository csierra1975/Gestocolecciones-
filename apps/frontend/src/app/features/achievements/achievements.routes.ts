import type { Routes } from '@angular/router';

/** Mis logros: solo con sesión. */
export const ACHIEVEMENTS_ROUTES: Routes = [
  {
    path: '',
    title: 'titles.achievements',
    loadComponent: () => import('./achievements.page').then((m) => m.AchievementsPage),
  },
];
