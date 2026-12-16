import { randomBytes } from 'node:crypto';
import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/env.schema.js';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  ID_GENERATOR,
  type IdGenerator,
} from '../../shared-kernel/application/ports/id-generator.js';
import { CollectionsModule, GetItem } from '../collections/index.js';
import { DeletePhoto } from './application/delete-photo.use-case.js';
import { TagPhoto } from './application/tag-photo.use-case.js';
import { ListPhotos } from './application/list-photos.use-case.js';
import { IMAGE_PROCESSOR, type ImageProcessor } from './application/ports/image-processor.js';
import { ITEM_ACCESS, type ItemAccess } from './application/ports/item-access.js';
import { PHOTO_REPOSITORY, type PhotoRepository } from './application/ports/photo-repository.js';
import { PHOTO_STORAGE, type PhotoStorage } from './application/ports/photo-storage.js';
import { PurgeOrphanPhotos } from './application/purge-orphan-photos.use-case.js';
import { UploadPhoto } from './application/upload-photo.use-case.js';
import { CollectionsItemAccess } from './infrastructure/collections-item-access.js';
import { PhotoPurgeScheduler } from './infrastructure/jobs/photo-purge-scheduler.js';
import { DrizzlePhotoRepository } from './infrastructure/persistence/drizzle-photo-repository.js';
import { SharpImageProcessor } from './infrastructure/sharp-image-processor.js';
import { LocalPhotoStorage } from './infrastructure/storage/local-photo-storage.js';
import { S3PhotoStorage } from './infrastructure/storage/s3-photo-storage.js';
import { newStorageKey } from './infrastructure/storage/storage-key.js';
import { UrlSigner } from './infrastructure/storage/url-signer.js';
import { MediaFilesController } from './interface/media-files.controller.js';
import { PhotosController } from './interface/photos.controller.js';

/** Token del planificador de la purga; `null` si está desactivada. */
export const PHOTO_PURGE_SCHEDULER = Symbol('PhotoPurgeScheduler');

const MINUTE_MS = 60 * 1000;
const PURGE_BATCH_SIZE = 200;

/** Almacenamiento según MEDIA_STORAGE (ADR 031): disco local o S3 y compatibles. */
function photoStorage(config: AppConfig, clock: Clock): PhotoStorage {
  if (config.MEDIA_STORAGE === 's3') {
    return new S3PhotoStorage({
      bucket: config.S3_BUCKET ?? '',
      region: config.S3_REGION,
      forcePathStyle: config.S3_FORCE_PATH_STYLE,
      ...(config.S3_ENDPOINT ? { endpoint: config.S3_ENDPOINT } : {}),
      ...(config.S3_ACCESS_KEY_ID && config.S3_SECRET_ACCESS_KEY
        ? {
            credentials: {
              accessKeyId: config.S3_ACCESS_KEY_ID,
              secretAccessKey: config.S3_SECRET_ACCESS_KEY,
            },
          }
        : {}),
    });
  }
  // Fuera de producción, sin secreto se usa uno efímero (las URLs caducan al reiniciar).
  const secret = config.MEDIA_SIGNING_SECRET ?? randomBytes(32).toString('hex');
  return new LocalPhotoStorage(config.MEDIA_LOCAL_DIR, new UrlSigner(secret), clock);
}

@Module({
  imports: [CollectionsModule],
  controllers: [PhotosController, MediaFilesController],
  providers: [
    {
      provide: PHOTO_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzlePhotoRepository(db),
    },
    {
      provide: PHOTO_STORAGE,
      inject: [APP_CONFIG, CLOCK],
      useFactory: photoStorage,
    },
    { provide: IMAGE_PROCESSOR, useValue: new SharpImageProcessor() },
    {
      provide: ITEM_ACCESS,
      inject: [GetItem],
      useFactory: (getItem: GetItem) => new CollectionsItemAccess(getItem),
    },
    {
      provide: UploadPhoto,
      inject: [
        APP_CONFIG,
        ITEM_ACCESS,
        PHOTO_REPOSITORY,
        PHOTO_STORAGE,
        IMAGE_PROCESSOR,
        ID_GENERATOR,
        CLOCK,
      ],
      useFactory: (
        config: AppConfig,
        items: ItemAccess,
        photos: PhotoRepository,
        storage: PhotoStorage,
        processor: ImageProcessor,
        ids: IdGenerator,
        clock: Clock,
      ) =>
        new UploadPhoto({
          items,
          photos,
          storage,
          processor,
          ids,
          clock,
          newKey: newStorageKey,
          urlTtlSeconds: config.MEDIA_URL_TTL_SECONDS,
        }),
    },
    {
      provide: ListPhotos,
      inject: [APP_CONFIG, ITEM_ACCESS, PHOTO_REPOSITORY, PHOTO_STORAGE, CLOCK],
      useFactory: (
        config: AppConfig,
        items: ItemAccess,
        photos: PhotoRepository,
        storage: PhotoStorage,
        clock: Clock,
      ) => new ListPhotos(items, photos, storage, clock, config.MEDIA_URL_TTL_SECONDS),
    },
    {
      provide: TagPhoto,
      inject: [APP_CONFIG, ITEM_ACCESS, PHOTO_REPOSITORY, PHOTO_STORAGE, CLOCK],
      useFactory: (
        config: AppConfig,
        items: ItemAccess,
        photos: PhotoRepository,
        storage: PhotoStorage,
        clock: Clock,
      ) => new TagPhoto(items, photos, storage, clock, config.MEDIA_URL_TTL_SECONDS),
    },
    {
      provide: DeletePhoto,
      inject: [ITEM_ACCESS, PHOTO_REPOSITORY, PHOTO_STORAGE],
      useFactory: (items: ItemAccess, photos: PhotoRepository, storage: PhotoStorage) =>
        new DeletePhoto(items, photos, storage),
    },
    {
      provide: PurgeOrphanPhotos,
      inject: [PHOTO_REPOSITORY, PHOTO_STORAGE],
      useFactory: (photos: PhotoRepository, storage: PhotoStorage) =>
        new PurgeOrphanPhotos(photos, storage, PURGE_BATCH_SIZE),
    },
    {
      provide: PHOTO_PURGE_SCHEDULER,
      inject: [APP_CONFIG, PurgeOrphanPhotos],
      useFactory: (config: AppConfig, purge: PurgeOrphanPhotos) =>
        config.MEDIA_PURGE_ENABLED
          ? new PhotoPurgeScheduler(purge, {
              redisUrl: config.REDIS_URL,
              intervalMs: config.MEDIA_PURGE_INTERVAL_MINUTES * MINUTE_MS,
            })
          : null,
    },
  ],
})
export class MediaModule {}
