import type { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { itemNotFound } from './photo-errors.js';
import { viewOf, type PhotoView } from './photo-view.js';
import type { ItemAccess } from './ports/item-access.js';
import type { PhotoRepository } from './ports/photo-repository.js';
import type { PhotoStorage } from './ports/photo-storage.js';

export interface ItemPhotosQuery {
  readonly userId: string;
  readonly collectionId: string;
  readonly itemId: string;
}

/** Fotos de un ítem propio con URLs firmadas recién generadas. */
export class ListPhotos {
  constructor(
    private readonly items: ItemAccess,
    private readonly photos: PhotoRepository,
    private readonly storage: PhotoStorage,
    private readonly clock: Clock,
    private readonly urlTtlSeconds: number,
  ) {}

  async execute(query: ItemPhotosQuery): Promise<Result<PhotoView[], NotFoundError>> {
    if (!(await this.items.isOwnedItem(query))) return err(itemNotFound());
    const photos = await this.photos.listByItem(query.itemId, query.userId);
    const policy = {
      storage: this.storage,
      ttlSeconds: this.urlTtlSeconds,
      now: () => this.clock.now(),
    };
    return ok(await Promise.all(photos.map((photo) => viewOf(photo, policy))));
  }
}
