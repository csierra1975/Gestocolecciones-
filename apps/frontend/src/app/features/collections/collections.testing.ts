import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { CollectionType } from '@gestocolecciones/contracts';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import type { Collection } from '../../data-access/api/generated/models/collection';
import type { Item } from '../../data-access/api/generated/models/item';
import type { Platform } from '../../data-access/collections/collections-api.service';
import type { ListedItem } from './collection-view-model';
import boardgames from '../../shared/testing/boardgames-type.json';
import books from '../../shared/testing/books-type.json';
import magicCards from '../../shared/testing/magic-cards-type.json';
import movies from '../../shared/testing/movies-type.json';
import pokemonCards from '../../shared/testing/pokemon-cards-type.json';
import videogames from '../../shared/testing/videogames-type.json';

export const API = '/api/v1';
export const COLLECTION_ID = '0194a000-0000-7000-8000-000000000001';
export const ITEM_ID = '0194a000-0000-7000-8000-000000000101';
export const PS2 = '01940000-0000-7000-8000-000000000202';
export const SWITCH = '01940000-0000-7000-8000-000000000307';

export const VIDEOGAMES = videogames as CollectionType;
export const MOVIES = movies as CollectionType;
export const POKEMON_CARDS = pokemonCards as CollectionType;
export const MAGIC_CARDS = magicCards as CollectionType;
export const BOOKS = books as CollectionType;
export const BOARDGAMES = boardgames as CollectionType;
const TYPES = [VIDEOGAMES, MOVIES, POKEMON_CARDS, MAGIC_CARDS, BOOKS, BOARDGAMES];

export const PLATFORMS: Platform[] = [
  {
    id: PS2,
    slug: 'ps2',
    name: 'PlayStation 2',
    manufacturer: 'Sony',
    generation: 6,
    platformType: 'console',
  },
  {
    id: SWITCH,
    slug: 'switch',
    name: 'Nintendo Switch',
    manufacturer: 'Nintendo',
    generation: 9,
    platformType: 'hybrid',
  },
];

/** Campos propios de ejemplo: un número y una lista con opciones escritas por la persona. */
export const CUSTOM_FIELDS: Collection['customFields'] = [
  {
    key: 'cf_hours001',
    label: 'Horas',
    dataType: 'number',
    required: false,
    public: true,
    constraints: { integer: true, min: 0 },
  },
  {
    key: 'cf_shelf001',
    label: 'Balda',
    dataType: 'select',
    required: false,
    public: true,
    options: [
      { value: 'o_top00001', label: 'Arriba' },
      { value: 'o_down0001', label: 'Abajo' },
    ],
  },
];

export function aCollection(overrides: Partial<Collection> = {}): Collection {
  return {
    id: COLLECTION_ID,
    typeId: 'videogames',
    typeVersion: 1,
    name: 'Mis juegos',
    description: null,
    currency: 'EUR',
    customFields: [],
    visibility: 'private',
    shareId: COLLECTION_ID,
    publishedAt: null,
    version: 1,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

export function anItem(overrides: Partial<Item> = {}): Item {
  return {
    id: ITEM_ID,
    collectionId: COLLECTION_ID,
    kind: 'game',
    title: 'Shadow of the Colossus',
    description: null,
    status: 'owned',
    quantity: 1,
    condition: null,
    acquiredAt: null,
    tags: [],
    purchasePrice: null,
    purchasePlace: null,
    attributes: { platform: PS2, format: 'physical', region: 'pal' },
    customValues: {},
    platformId: PS2,
    catalogEntryId: null,
    lockedByAgreementId: null,
    source: 'manual',
    hidden: false,
    version: 1,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

/** Ítem tal como llega en el listado de la colección. */
export function aListedItem(overrides: Partial<ListedItem> = {}): ListedItem {
  return { ...anItem(), work: null, group: null, ...overrides };
}

/** HTTP de pruebas con el interceptor de Problem Details y el router. */
export function collectionsTestingProviders() {
  return [
    provideHttpClient(withInterceptors([problemDetailsInterceptor])),
    provideHttpClientTesting(),
    provideApiConfiguration(API),
    provideRouter([]),
  ];
}

export const backend = (): HttpTestingController => TestBed.inject(HttpTestingController);

/** Responde a la carga del contexto de una colección: la colección, las plataformas y el tipo. */
export async function flushCollectionContext(
  http: HttpTestingController,
  collection: Collection = aCollection(),
): Promise<void> {
  http.expectOne(`${API}/collections/${collection.id}`).flush(collection);
  http.expectOne(`${API}/platforms`).flush({ items: PLATFORMS });
  // El tipo se pide cuando llega la colección.
  const type = await vi.waitFor(() =>
    http.expectOne(`${API}/collection-types/${collection.typeId}`),
  );
  type.flush(TYPES.find(({ id }) => id === collection.typeId) ?? VIDEOGAMES);
}

export const problem = (
  status: number,
  code: string,
  errors?: { path: string; code: string }[],
) => ({
  type: 'about:blank',
  title: code,
  status,
  code,
  ...(errors ? { errors } : {}),
});
