import type { CollectionType } from '@gestocolecciones/contracts';
import { firstValueFrom } from 'rxjs';
import type { Collection } from '../../data-access/api/generated/models/collection';
import type {
  CollectionsApi,
  Platform,
} from '../../data-access/collections/collections-api.service';

/** Lo que necesitan las pantallas de ítems: la colección, su tipo y el catálogo de plataformas. */
export interface CollectionContext {
  readonly collection: Collection;
  readonly type: CollectionType;
  readonly platforms: Platform[];
}

export async function loadCollectionContext(
  api: CollectionsApi,
  collectionId: string,
): Promise<CollectionContext> {
  const [collection, platforms] = await Promise.all([
    firstValueFrom(api.getCollection(collectionId)),
    firstValueFrom(api.listPlatforms()),
  ]);
  const type = await firstValueFrom(api.getCollectionType(collection.typeId));
  return { collection, type, platforms };
}
