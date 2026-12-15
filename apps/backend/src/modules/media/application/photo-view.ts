import type { Photo } from '../domain/photo.js';
import type { PhotoStorage } from './ports/photo-storage.js';

/** Foto con su URL firmada y el momento en que caduca. */
export interface PhotoView {
  readonly photo: Photo;
  readonly url: string;
  readonly urlExpiresAt: Date;
}

export interface PhotoUrlPolicy {
  readonly storage: PhotoStorage;
  readonly ttlSeconds: number;
  readonly now: () => Date;
}

export async function viewOf(photo: Photo, policy: PhotoUrlPolicy): Promise<PhotoView> {
  const url = await policy.storage.signedUrl(photo.storageKey, policy.ttlSeconds);
  return {
    photo,
    url,
    urlExpiresAt: new Date(policy.now().getTime() + policy.ttlSeconds * 1000),
  };
}
