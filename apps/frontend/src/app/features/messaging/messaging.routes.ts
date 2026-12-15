import type { Routes } from '@angular/router';

/** Mensajes privados: la lista, una conversación y escribir a alguien (`?to=alias`). */
export const MESSAGING_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./messages.page').then((m) => m.MessagesPage),
  },
  {
    path: ':id',
    loadComponent: () => import('./messages.page').then((m) => m.MessagesPage),
  },
];
