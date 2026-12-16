import { Photo, type PhotoProps } from '../domain/photo.js';

export const PHOTO_OWNER = '00000000-0000-7000-8000-000000000001';
export const PHOTO_COLLECTION = '00000000-0000-7000-8000-00000000c001';
export const PHOTO_ITEM = '00000000-0000-7000-8000-0000000a0001';

let sequence = 0;

/** Foto de prueba con valores por defecto válidos. */
export function aPhoto(overrides: Partial<PhotoProps> = {}): Photo {
  sequence++;
  const n = String(sequence).padStart(4, '0');
  return Photo.create({
    id: `00000000-0000-7000-8000-00000000${n}`,
    ownerId: PHOTO_OWNER,
    collectionId: PHOTO_COLLECTION,
    itemId: PHOTO_ITEM,
    storageKey: `${n.padStart(32, '0')}.webp`,
    contentType: 'image/webp',
    width: 640,
    height: 480,
    sizeBytes: 1234,
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, sequence)),
    component: null,
    defects: [],
    ...overrides,
  });
}
