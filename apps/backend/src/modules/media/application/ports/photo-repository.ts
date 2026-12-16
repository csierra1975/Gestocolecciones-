import type { Photo } from '../../domain/photo.js';

export interface PhotoRepository {
  insert(photo: Photo): Promise<void>;
  /** Fotos de un ítem propio, de la más antigua a la más reciente. */
  listByItem(itemId: string, ownerId: string): Promise<Photo[]>;
  countByItem(itemId: string): Promise<number>;
  findOwned(photoId: string, itemId: string, ownerId: string): Promise<Photo | null>;
  /** Guarda el componente y los defectos de la foto. */
  saveTags(photo: Photo): Promise<void>;
  delete(photoId: string): Promise<void>;
  /** Fotos cuyo ítem ya no existe (pendientes de borrar del almacenamiento). */
  listOrphans(limit: number): Promise<Photo[]>;
}

export const PHOTO_REPOSITORY = Symbol('PhotoRepository');
