import type { Routes } from '@angular/router';

/** Colecciones e ítems. Cada pantalla se carga al entrar en ella. */
export const COLLECTIONS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./collections-list.page').then((m) => m.CollectionsListPage),
  },
  {
    path: 'new',
    loadComponent: () => import('./collection-form.page').then((m) => m.CollectionFormPage),
  },
  {
    path: ':collectionId',
    loadComponent: () => import('./collection-items.page').then((m) => m.CollectionItemsPage),
  },
  {
    path: ':collectionId/edit',
    loadComponent: () => import('./collection-form.page').then((m) => m.CollectionFormPage),
  },
  {
    path: ':collectionId/import',
    loadComponent: () => import('./import.page').then((m) => m.ImportPage),
  },
  {
    path: ':collectionId/export',
    loadComponent: () => import('./export.page').then((m) => m.ExportPage),
  },
  {
    path: ':collectionId/stats',
    loadComponent: () => import('./collection-stats.page').then((m) => m.CollectionStatsPage),
  },
  {
    path: ':collectionId/fields',
    loadComponent: () => import('./custom-fields.page').then((m) => m.CustomFieldsPage),
  },
  {
    path: ':collectionId/items/new',
    loadComponent: () => import('./item-form.page').then((m) => m.ItemFormPage),
  },
  {
    path: ':collectionId/items/:itemId',
    loadComponent: () => import('./item-detail.page').then((m) => m.ItemDetailPage),
  },
  {
    path: ':collectionId/items/:itemId/edit',
    loadComponent: () => import('./item-form.page').then((m) => m.ItemFormPage),
  },
];
