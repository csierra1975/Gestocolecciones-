import type { Routes } from '@angular/router';

/** Vistas públicas de colecciones compartidas (`/c/...`), sin cuenta. */
export const SHOWCASE_ROUTES: Routes = [
  {
    path: ':collectionId',
    loadComponent: () => import('./public-collection.page').then((m) => m.PublicCollectionPage),
  },
  {
    path: ':collectionId/items/:itemId',
    loadComponent: () => import('./public-item.page').then((m) => m.PublicItemPage),
  },
];
