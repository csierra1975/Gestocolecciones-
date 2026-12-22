import type { Routes } from '@angular/router';
import { moderatorGuard } from '../../core/auth/auth.guards';

/** Retos: se ven sin cuenta; crearlos es cosa de moderación. */
export const CHALLENGES_ROUTES: Routes = [
  {
    path: '',
    title: 'titles.challenges',
    pathMatch: 'full',
    loadComponent: () => import('./challenges.page').then((m) => m.ChallengesPage),
  },
  {
    path: 'new',
    title: 'titles.newChallenge',
    canActivate: [moderatorGuard],
    loadComponent: () => import('./new-challenge.page').then((m) => m.NewChallengePage),
  },
  {
    path: ':id',
    title: 'titles.challenge',
    loadComponent: () => import('./challenge.page').then((m) => m.ChallengePage),
  },
];
