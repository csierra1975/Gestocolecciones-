import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { CollectionType } from '@gestocolecciones/contracts';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import type { PublicCollection, PublicItem } from '../../data-access/showcase/showcase-api.service';
import videogames from '../../shared/testing/videogames-type.json';

export const API = '/api/v1';
export const VIDEOGAMES = videogames as CollectionType;
export const COLLECTION_ID = '01940000-0000-7000-8000-00000000c001';
export const ITEM_ID = '01940000-0000-7000-8000-0000000a0001';
export const PS2 = '01940000-0000-7000-8000-000000000202';
export const PLATFORMS = {
  items: [
    {
      id: PS2,
      slug: 'ps2',
      name: 'PlayStation 2',
      manufacturer: 'Sony',
      generation: 6,
      platformType: 'home',
    },
  ],
};

/** HTTP de pruebas con el interceptor de Problem Details, la URL de la API y el router. */
export function httpTestingProviders() {
  return [
    provideHttpClient(withInterceptors([problemDetailsInterceptor])),
    provideHttpClientTesting(),
    provideApiConfiguration(API),
    provideRouter([]),
  ];
}

export const testBackend = (): HttpTestingController => TestBed.inject(HttpTestingController);

export const problem = (status: number, code: string) => ({
  type: 'about:blank',
  title: code,
  status,
  code,
});

export function aPublicCollection(overrides: Partial<PublicCollection> = {}): PublicCollection {
  return {
    id: COLLECTION_ID,
    typeId: 'videogames',
    name: 'Retro PAL',
    description: 'Lo mejor de la sexta generación',
    itemCount: 1,
    publishedAt: '2026-12-01T10:00:00.000Z',
    visibility: 'public',
    owner: { handle: 'ada_retro', displayName: 'Ada' },
    customFields: [{ key: 'cf_hours001', label: 'Horas', dataType: 'number' }],
    ...overrides,
  };
}

export function aPublicItem(overrides: Partial<PublicItem> = {}): PublicItem {
  return {
    id: ITEM_ID,
    collectionId: COLLECTION_ID,
    kind: 'game',
    title: 'Shadow of the Colossus',
    description: null,
    status: 'owned',
    quantity: 1,
    condition: { grade: 'very_good' },
    tags: ['joya'],
    attributes: { platform: PS2, format: 'physical', region: 'pal' },
    customValues: { cf_hours001: 40 },
    platformId: PS2,
    catalogEntryId: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}
