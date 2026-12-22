import type { Routes } from '@angular/router';

/** Colecciones e ítems. Cada pantalla se carga al entrar en ella. */
export const COLLECTIONS_ROUTES: Routes = [
  {
    path: '',
    title: 'titles.collections',
    loadComponent: () => import('./collections-list.page').then((m) => m.CollectionsListPage),
  },
  {
    path: 'new',
    title: 'titles.newCollection',
    loadComponent: () => import('./collection-form.page').then((m) => m.CollectionFormPage),
  },
  {
    path: ':collectionId',
    title: 'titles.collection',
    loadComponent: () => import('./collection-items.page').then((m) => m.CollectionItemsPage),
  },
  {
    path: ':collectionId/edit',
    title: 'titles.editCollection',
    loadComponent: () => import('./collection-form.page').then((m) => m.CollectionFormPage),
  },
  {
    path: ':collectionId/import',
    title: 'titles.import',
    loadComponent: () => import('./import.page').then((m) => m.ImportPage),
  },
  {
    path: ':collectionId/export',
    title: 'titles.export',
    loadComponent: () => import('./export.page').then((m) => m.ExportPage),
  },
  {
    path: ':collectionId/stats',
    title: 'titles.stats',
    loadComponent: () => import('./collection-stats.page').then((m) => m.CollectionStatsPage),
  },
  {
    path: ':collectionId/fields',
    title: 'titles.customFields',
    loadComponent: () => import('./custom-fields.page').then((m) => m.CustomFieldsPage),
  },
  {
    path: ':collectionId/items/new',
    title: 'titles.newItem',
    loadComponent: () => import('./item-form.page').then((m) => m.ItemFormPage),
  },
  {
    path: ':collectionId/items/:itemId',
    title: 'titles.item',
    loadComponent: () => import('./item-detail.page').then((m) => m.ItemDetailPage),
  },
  {
    path: ':collectionId/items/:itemId/edit',
    title: 'titles.editItem',
    loadComponent: () => import('./item-form.page').then((m) => m.ItemFormPage),
  },
];
