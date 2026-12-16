import type { PhotoRepository } from '../application/ports/photo-repository.js';
import { Photo } from '../domain/photo.js';

/** Fake en memoria de PhotoRepository. `orphan` simula el ON DELETE SET NULL de la base. */
export class InMemoryPhotoRepository implements PhotoRepository {
  private readonly photos = new Map<string, Photo>();

  insert(photo: Photo): Promise<void> {
    this.photos.set(photo.id, photo);
    return Promise.resolve();
  }

  listByItem(itemId: string, ownerId: string): Promise<Photo[]> {
    return Promise.resolve(
      this.all()
        .filter((p) => p.itemId === itemId && p.toProps().ownerId === ownerId)
        .sort(
          (a, b) =>
            a.toProps().createdAt.getTime() - b.toProps().createdAt.getTime() ||
            a.id.localeCompare(b.id),
        ),
    );
  }

  countByItem(itemId: string): Promise<number> {
    return Promise.resolve(this.all().filter((p) => p.itemId === itemId).length);
  }

  findOwned(photoId: string, itemId: string, ownerId: string): Promise<Photo | null> {
    const photo = this.photos.get(photoId);
    return Promise.resolve(
      photo && photo.itemId === itemId && photo.toProps().ownerId === ownerId ? photo : null,
    );
  }

  saveTags(photo: Photo): Promise<void> {
    if (this.photos.has(photo.id)) this.photos.set(photo.id, photo);
    return Promise.resolve();
  }

  delete(photoId: string): Promise<void> {
    this.photos.delete(photoId);
    return Promise.resolve();
  }

  listOrphans(limit: number): Promise<Photo[]> {
    return Promise.resolve(
      this.all()
        .filter((p) => p.itemId === null)
        .slice(0, limit),
    );
  }

  /** Lo que hace la base de datos al borrar el ítem. */
  orphan(itemId: string): void {
    for (const photo of this.all()) {
      if (photo.itemId === itemId) {
        this.photos.set(photo.id, Photo.fromPersistence({ ...photo.toProps(), itemId: null }));
      }
    }
  }

  private all(): Photo[] {
    return [...this.photos.values()];
  }
}
