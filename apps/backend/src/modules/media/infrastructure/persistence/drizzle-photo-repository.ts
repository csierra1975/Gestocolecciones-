import { and, asc, count, eq, isNull } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { PhotoRepository } from '../../application/ports/photo-repository.js';
import { Photo } from '../../domain/photo.js';
import { itemPhotos, type ItemPhotoRow } from './media.schema.js';

/** Fotos en PostgreSQL (`item_photos`); los ficheros van en el almacenamiento. */
export class DrizzlePhotoRepository implements PhotoRepository {
  constructor(private readonly db: Database) {}

  async insert(photo: Photo): Promise<void> {
    const props = photo.toProps();
    await this.db.insert(itemPhotos).values({ ...props, defects: [...props.defects] });
  }

  async listByItem(itemId: string, ownerId: string): Promise<Photo[]> {
    const rows = await this.db
      .select()
      .from(itemPhotos)
      .where(and(eq(itemPhotos.itemId, itemId), eq(itemPhotos.ownerId, ownerId)))
      .orderBy(asc(itemPhotos.createdAt), asc(itemPhotos.id));
    return rows.map(toPhoto);
  }

  async countByItem(itemId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(itemPhotos)
      .where(eq(itemPhotos.itemId, itemId));
    return row?.total ?? 0;
  }

  async findOwned(photoId: string, itemId: string, ownerId: string): Promise<Photo | null> {
    const [row] = await this.db
      .select()
      .from(itemPhotos)
      .where(
        and(
          eq(itemPhotos.id, photoId),
          eq(itemPhotos.itemId, itemId),
          eq(itemPhotos.ownerId, ownerId),
        ),
      );
    return row ? toPhoto(row) : null;
  }

  async saveTags(photo: Photo): Promise<void> {
    const { component, defects } = photo.toProps();
    await this.db
      .update(itemPhotos)
      .set({ component, defects: [...defects] })
      .where(eq(itemPhotos.id, photo.id));
  }

  async delete(photoId: string): Promise<void> {
    await this.db.delete(itemPhotos).where(eq(itemPhotos.id, photoId));
  }

  async listOrphans(limit: number): Promise<Photo[]> {
    const rows = await this.db
      .select()
      .from(itemPhotos)
      .where(isNull(itemPhotos.itemId))
      .orderBy(asc(itemPhotos.createdAt))
      .limit(limit);
    return rows.map(toPhoto);
  }
}

const toPhoto = (row: ItemPhotoRow): Photo => Photo.fromPersistence(row);
