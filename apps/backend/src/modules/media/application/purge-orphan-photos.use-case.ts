import type { PhotoRepository } from './ports/photo-repository.js';
import type { PhotoStorage } from './ports/photo-storage.js';

export interface PurgeSummary {
  readonly purged: number;
  readonly failed: number;
}

/**
 * Borra del almacenamiento las fotos de ítems que ya no existen (al borrar un ítem o una
 * colección, la base de datos deja `item_id` a null). Así collections no depende de media.
 * Si un fichero no se puede borrar, la fila se queda y se reintenta en la siguiente pasada.
 */
export class PurgeOrphanPhotos {
  constructor(
    private readonly photos: PhotoRepository,
    private readonly storage: PhotoStorage,
    private readonly batchSize: number,
  ) {}

  async execute(): Promise<PurgeSummary> {
    let purged = 0;
    let failed = 0;
    for (const photo of await this.photos.listOrphans(this.batchSize)) {
      try {
        await this.storage.delete(photo.storageKey);
        await this.photos.delete(photo.id);
        purged++;
      } catch {
        failed++;
      }
    }
    return { purged, failed };
  }
}
