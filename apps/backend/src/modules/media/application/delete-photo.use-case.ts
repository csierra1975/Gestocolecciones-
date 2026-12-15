import type { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { itemNotFound, photoNotFound } from './photo-errors.js';
import type { ItemPhotosQuery } from './list-photos.use-case.js';
import type { ItemAccess } from './ports/item-access.js';
import type { PhotoRepository } from './ports/photo-repository.js';
import type { PhotoStorage } from './ports/photo-storage.js';

/**
 * Borra una foto propia. Primero el fichero y después la fila: si el almacenamiento falla,
 * la foto sigue visible y se puede reintentar, en vez de quedar un fichero sin dueño.
 */
export class DeletePhoto {
  constructor(
    private readonly items: ItemAccess,
    private readonly photos: PhotoRepository,
    private readonly storage: PhotoStorage,
  ) {}

  async execute(
    command: ItemPhotosQuery & { photoId: string },
  ): Promise<Result<void, NotFoundError>> {
    if (!(await this.items.isOwnedItem(command))) return err(itemNotFound());
    const photo = await this.photos.findOwned(command.photoId, command.itemId, command.userId);
    if (!photo) return err(photoNotFound());
    await this.storage.delete(photo.storageKey);
    await this.photos.delete(photo.id);
    return ok(undefined);
  }
}
