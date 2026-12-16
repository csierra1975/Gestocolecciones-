import type { NotFoundError, ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { itemNotFound, photoNotFound } from './photo-errors.js';
import type { ItemPhotosQuery } from './list-photos.use-case.js';
import { viewOf, type PhotoView } from './photo-view.js';
import type { ItemAccess } from './ports/item-access.js';
import type { PhotoRepository } from './ports/photo-repository.js';
import type { PhotoStorage } from './ports/photo-storage.js';

/** Marca qué componente enseña una foto propia y qué defectos se ven en ella (ADR 051). */
export class TagPhoto {
  constructor(
    private readonly items: ItemAccess,
    private readonly photos: PhotoRepository,
    private readonly storage: PhotoStorage,
    private readonly clock: Clock,
    private readonly urlTtlSeconds: number,
  ) {}

  async execute(
    command: ItemPhotosQuery & {
      photoId: string;
      component: string | null;
      defects: readonly string[];
    },
  ): Promise<Result<PhotoView, NotFoundError | ValidationError>> {
    if (!(await this.items.isOwnedItem(command))) return err(itemNotFound());
    const photo = await this.photos.findOwned(command.photoId, command.itemId, command.userId);
    if (!photo) return err(photoNotFound());
    const tagged = photo.tagged(command.component, command.defects);
    if (!tagged.ok) return tagged;
    await this.photos.saveTags(tagged.value);
    return ok(
      await viewOf(tagged.value, {
        storage: this.storage,
        ttlSeconds: this.urlTtlSeconds,
        now: () => this.clock.now(),
      }),
    );
  }
}
