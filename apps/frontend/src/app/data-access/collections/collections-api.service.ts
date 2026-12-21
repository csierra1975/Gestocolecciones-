import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import {
  ATTRIBUTE_FILTER_PREFIX,
  CUSTOM_FIELD_FILTER_PREFIX,
  type CollectionType,
  type ItemGrouping,
  type ItemListSort,
  type ItemStatus,
} from '@gestocolecciones/contracts';
import { catchError, map, shareReplay, throwError, type Observable } from 'rxjs';
import { ApiConfiguration } from '../api/generated/api-configuration';
import { listItems } from '../api/generated/fn/items/list-items';
import type { Collection } from '../api/generated/models/collection';
import type { CollectionStats } from '../api/generated/models/collection-stats';
import type { CreateCollectionRequest } from '../api/generated/models/create-collection-request';
import type { CreateItemRequest } from '../api/generated/models/create-item-request';
import type { Item } from '../api/generated/models/item';
import type { ItemPage } from '../api/generated/models/item-page';
import type { PlatformList } from '../api/generated/models/platform-list';
import type { UpdateCollectionRequest } from '../api/generated/models/update-collection-request';
import type { UpdateCustomFieldsRequest } from '../api/generated/models/update-custom-fields-request';
import type { UpdateItemRequest } from '../api/generated/models/update-item-request';
import { CollectionTypesService } from '../api/generated/services/collection-types.service';
import { CollectionsService } from '../api/generated/services/collections.service';
import { ItemsService } from '../api/generated/services/items.service';
import { PlatformsService } from '../api/generated/services/platforms.service';

export type Platform = PlatformList['items'][number];

/** Filtros del listado de ítems. `attributes` son filtros por campos específicos del tipo. */
export interface ItemQuery {
  readonly q?: string;
  readonly kind?: string;
  readonly platform?: string;
  readonly status?: ItemStatus;
  readonly sort?: ItemListSort;
  readonly order?: 'asc' | 'desc';
  readonly group?: ItemGrouping;
  readonly attributes?: Readonly<Record<string, string>>;
  /** Filtros por campos propios de la colección, por su clave. */
  readonly customValues?: Readonly<Record<string, string>>;
}

export const ITEMS_PAGE_SIZE = 24;

/** Bloqueo optimista: la API publica la versión como ETag débil. */
export const etagOf = (version: number): string => `W/"${String(version)}"`;

/**
 * Acceso a colecciones, ítems y datos de referencia (tipos y plataformas) sobre el cliente
 * generado. Los datos de referencia se cachean durante la sesión: cambian con un despliegue.
 */
@Injectable({ providedIn: 'root' })
export class CollectionsApi {
  private readonly collections = inject(CollectionsService);
  private readonly items = inject(ItemsService);
  private readonly types = inject(CollectionTypesService);
  private readonly platformsApi = inject(PlatformsService);
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfiguration);

  private readonly typeCache = new Map<string, Observable<CollectionType>>();
  private platformCache: Observable<Platform[]> | null = null;

  listCollections(): Observable<Collection[]> {
    return this.collections.listCollections().pipe(map((list) => list.items));
  }

  getCollection(collectionId: string): Observable<Collection> {
    return this.collections.getCollection({ collectionId });
  }

  createCollection(body: CreateCollectionRequest): Observable<Collection> {
    return this.collections.createCollection({ body });
  }

  updateCollection(
    collection: Pick<Collection, 'id' | 'version'>,
    body: UpdateCollectionRequest,
  ): Observable<Collection> {
    return this.collections.updateCollection({
      collectionId: collection.id,
      'If-Match': etagOf(collection.version),
      body,
    });
  }

  /** Cambia el enlace secreto de la colección; el anterior deja de funcionar. */
  renewShareLink(collection: Pick<Collection, 'id' | 'version'>): Observable<Collection> {
    return this.collections.renewShareLink({
      collectionId: collection.id,
      'If-Match': etagOf(collection.version),
    });
  }

  /** Sustituye la lista de campos propios de la colección (los que no se envían se borran). */
  updateCustomFields(
    collection: Pick<Collection, 'id' | 'version'>,
    body: UpdateCustomFieldsRequest,
  ): Observable<Collection> {
    return this.collections.updateCustomFields({
      collectionId: collection.id,
      'If-Match': etagOf(collection.version),
      body,
    });
  }

  /** Resumen de la colección: recuentos, gasto por moneda y altas de los últimos 12 meses. */
  getCollectionStats(collectionId: string): Observable<CollectionStats> {
    return this.collections.getCollectionStats({ collectionId });
  }

  deleteCollection(collectionId: string): Observable<void> {
    return this.collections.deleteCollection({ collectionId });
  }

  listCollectionTypes(): Observable<CollectionType[]> {
    return this.types.listCollectionTypes().pipe(map((list) => list.items));
  }

  getCollectionType(typeId: string): Observable<CollectionType> {
    const cached = this.typeCache.get(typeId);
    if (cached) return cached;
    const request = this.types.getCollectionType({ typeId }).pipe(
      catchError((error: unknown) => {
        this.typeCache.delete(typeId);
        return throwError(() => error);
      }),
      shareReplay(1),
    );
    this.typeCache.set(typeId, request);
    return request;
  }

  listPlatforms(): Observable<Platform[]> {
    this.platformCache ??= this.platformsApi.listPlatforms().pipe(
      map((list) => list.items),
      catchError((error: unknown) => {
        this.platformCache = null;
        return throwError(() => error);
      }),
      shareReplay(1),
    );
    return this.platformCache;
  }

  /**
   * El cliente generado no conoce los filtros `attr.*` ni `cf.*` (dependen del tipo y de la
   * colección), así que la
   * petición se monta aquí con la misma ruta que publica el contrato.
   */
  listItems(collectionId: string, query: ItemQuery, cursor?: string): Observable<ItemPage> {
    let params = new HttpParams().set('limit', ITEMS_PAGE_SIZE);
    const plain = {
      q: query.q?.trim(),
      kind: query.kind,
      platform: query.platform,
      status: query.status,
      sort: query.sort,
      order: query.order,
      group: query.group,
      cursor,
    };
    for (const [key, value] of Object.entries(plain)) {
      if (value) params = params.set(key, value);
    }
    for (const [key, value] of Object.entries(query.attributes ?? {})) {
      if (value) params = params.set(`${ATTRIBUTE_FILTER_PREFIX}${key}`, value);
    }
    for (const [key, value] of Object.entries(query.customValues ?? {})) {
      if (value) params = params.set(`${CUSTOM_FIELD_FILTER_PREFIX}${key}`, value);
    }
    const path = listItems.PATH.replace('{collectionId}', encodeURIComponent(collectionId));
    return this.http.get<ItemPage>(`${this.config.rootUrl}${path}`, { params });
  }

  getItem(collectionId: string, itemId: string): Observable<Item> {
    return this.items.getItem({ collectionId, itemId });
  }

  createItem(collectionId: string, body: CreateItemRequest): Observable<Item> {
    return this.items.createItem({ collectionId, body });
  }

  updateItem(item: Pick<Item, 'id' | 'collectionId' | 'version'>, body: UpdateItemRequest) {
    return this.items.updateItem({
      collectionId: item.collectionId,
      itemId: item.id,
      'If-Match': etagOf(item.version),
      body,
    });
  }

  deleteItem(collectionId: string, itemId: string): Observable<void> {
    return this.items.deleteItem({ collectionId, itemId });
  }
}
