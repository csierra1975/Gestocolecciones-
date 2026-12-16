import { MAX_PHOTOS_PER_ITEM, PHOTO_MAX_BYTES } from '@gestocolecciones/contracts';
import type {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { detectImageType } from '../../../shared-kernel/domain/image-signature.js';
import { Photo } from '../domain/photo.js';
import { invalidPhoto, itemNotFound, tooManyPhotos } from './photo-errors.js';
import { viewOf, type PhotoView } from './photo-view.js';
import type { ImageProcessor } from './ports/image-processor.js';
import type { ItemAccess } from './ports/item-access.js';
import type { PhotoRepository } from './ports/photo-repository.js';
import type { PhotoStorage } from './ports/photo-storage.js';

export interface UploadPhotoCommand {
  readonly userId: string;
  readonly collectionId: string;
  readonly itemId: string;
  readonly bytes: Uint8Array;
}

export interface UploadPhotoDeps {
  readonly items: ItemAccess;
  readonly photos: PhotoRepository;
  readonly storage: PhotoStorage;
  readonly processor: ImageProcessor;
  readonly ids: IdGenerator;
  readonly clock: Clock;
  /** Nombre aleatorio para el almacenamiento. */
  readonly newKey: () => string;
  readonly urlTtlSeconds: number;
}

/**
 * Sube una foto de un ítem propio. El tipo se decide por la firma del fichero; la imagen se
 * reprocesa (sin EXIF ni ubicación) antes de guardarla con un nombre aleatorio.
 */
export class UploadPhoto {
  constructor(private readonly deps: UploadPhotoDeps) {}

  async execute(
    command: UploadPhotoCommand,
  ): Promise<Result<PhotoView, NotFoundError | ValidationError | ConflictError>> {
    const { items, photos, storage, processor, ids, clock } = this.deps;
    if (!(await items.isOwnedItem(command))) return err(itemNotFound());
    if (command.bytes.length > PHOTO_MAX_BYTES) return err(invalidPhoto('too_large'));
    if (!detectImageType(command.bytes)) return err(invalidPhoto('unsupported_type'));
    if ((await photos.countByItem(command.itemId)) >= MAX_PHOTOS_PER_ITEM) {
      return err(tooManyPhotos());
    }
    const image = await processor.process(command.bytes);
    if (!image) return err(invalidPhoto('invalid_image'));

    const photo = Photo.create({
      id: ids.next(),
      ownerId: command.userId,
      collectionId: command.collectionId,
      itemId: command.itemId,
      storageKey: this.deps.newKey(),
      contentType: image.contentType,
      width: image.width,
      height: image.height,
      sizeBytes: image.bytes.length,
      createdAt: clock.now(),
      component: null,
      defects: [],
    });
    await storage.put(photo.storageKey, image.bytes, image.contentType);
    try {
      await photos.insert(photo);
    } catch (error) {
      // Sin fila, el fichero no lo vería nadie: se borra para no dejar huérfanos.
      await storage.delete(photo.storageKey).catch(() => undefined);
      throw error;
    }
    return ok(await viewOf(photo, this.policy()));
  }

  private policy() {
    return {
      storage: this.deps.storage,
      ttlSeconds: this.deps.urlTtlSeconds,
      now: () => this.deps.clock.now(),
    };
  }
}
