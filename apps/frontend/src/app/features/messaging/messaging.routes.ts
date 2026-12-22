import type { Routes } from '@angular/router';

/** Mensajes privados: la lista, una conversación y escribir a alguien (`?to=alias`). */
export const MESSAGING_ROUTES: Routes = [
  {
    path: '',
    title: 'titles.messages',
    pathMatch: 'full',
    loadComponent: () => import('./messages.page').then((m) => m.MessagesPage),
  },
  {
    path: ':id',
    title: 'titles.conversation',
    loadComponent: () => import('./messages.page').then((m) => m.MessagesPage),
  },
];
