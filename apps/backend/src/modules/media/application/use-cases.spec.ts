import { MAX_PHOTOS_PER_ITEM, PHOTO_MAX_BYTES } from '@gestocolecciones/contracts';
import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import { FakeImageProcessor } from '../testing/fake-image-processor.js';
import { InMemoryPhotoRepository } from '../testing/in-memory-photo-repository.js';
import { InMemoryPhotoStorage } from '../testing/in-memory-photo-storage.js';
import { aPhoto, PHOTO_COLLECTION, PHOTO_ITEM, PHOTO_OWNER } from '../testing/photo.builder.js';
import { DeletePhoto } from './delete-photo.use-case.js';
import { ListPhotos } from './list-photos.use-case.js';
import type { ItemAccess } from './ports/item-access.js';
import { PurgeOrphanPhotos } from './purge-orphan-photos.use-case.js';
import { TagPhoto } from './tag-photo.use-case.js';
import { UploadPhoto } from './upload-photo.use-case.js';

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const BOB = '00000000-0000-7000-8000-000000000002';

/** Solo PHOTO_OWNER tiene el ítem PHOTO_ITEM en PHOTO_COLLECTION. */
const items: ItemAccess = {
  isOwnedItem: (q) =>
    Promise.resolve(
      q.userId === PHOTO_OWNER && q.collectionId === PHOTO_COLLECTION && q.itemId === PHOTO_ITEM,
    ),
};

function fixture() {
  const photos = new InMemoryPhotoRepository();
  const storage = new InMemoryPhotoStorage();
  const processor = new FakeImageProcessor();
  const clock = new FixedClock();
  let keys = 0;
  const upload = new UploadPhoto({
    items,
    photos,
    storage,
    processor,
    ids: new SequentialIdGenerator('photo'),
    clock,
    newKey: () => `${String(++keys).padStart(32, '0')}.webp`,
    urlTtlSeconds: 300,
  });
  const command = { userId: PHOTO_OWNER, collectionId: PHOTO_COLLECTION, itemId: PHOTO_ITEM };
  return { photos, storage, processor, clock, upload, command };
}

describe('UploadPhoto', () => {
  it('reprocesa la imagen, la guarda con nombre aleatorio y devuelve una URL firmada', async () => {
    const f = fixture();
    const result = await f.upload.execute({ ...f.command, bytes: JPEG });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const key = `${'1'.padStart(32, '0')}.webp`;
    expect(f.processor.received).toEqual([JPEG]);
    // Se guarda lo reprocesado, no lo que llegó.
    expect(f.storage.files.get(key)).toEqual({
      bytes: Uint8Array.from([1, 2, 3]),
      contentType: 'image/webp',
    });
    expect(result.value.url).toBe(`https://storage.test/${key}?ttl=300`);
    expect(result.value.urlExpiresAt.toISOString()).toBe('2026-01-01T00:05:00.000Z');
    expect(result.value.photo.toProps()).toMatchObject({
      ownerId: PHOTO_OWNER,
      itemId: PHOTO_ITEM,
      width: 640,
      height: 480,
      sizeBytes: 3,
    });
    expect(await f.photos.countByItem(PHOTO_ITEM)).toBe(1);
  });

  it('un ítem ajeno o inexistente no existe', async () => {
    const f = fixture();
    const result = await f.upload.execute({ ...f.command, userId: BOB, bytes: JPEG });
    expect(!result.ok && result.error.code).toBe('item_not_found');
    expect(f.storage.files.size).toBe(0);
  });

  it.each([
    ['too_large', new Uint8Array(PHOTO_MAX_BYTES + 1).fill(0xff)],
    ['unsupported_type', new TextEncoder().encode('<svg onload="alert(1)"/>')],
  ])('rechaza el fichero (%s) sin procesarlo', async (code, bytes) => {
    const f = fixture();
    const result = await f.upload.execute({ ...f.command, bytes });
    expect(!result.ok && 'issues' in result.error && result.error.issues).toEqual([
      { path: 'file', code },
    ]);
    expect(f.processor.received).toEqual([]);
  });

  it('rechaza una imagen que no se puede decodificar', async () => {
    const f = fixture();
    f.processor.broken = true;
    const result = await f.upload.execute({ ...f.command, bytes: JPEG });
    expect(!result.ok && 'issues' in result.error && result.error.issues).toEqual([
      { path: 'file', code: 'invalid_image' },
    ]);
    expect(f.storage.files.size).toBe(0);
  });

  it(`admite como mucho ${String(MAX_PHOTOS_PER_ITEM)} fotos por ítem`, async () => {
    const f = fixture();
    for (let i = 0; i < MAX_PHOTOS_PER_ITEM; i++) await f.photos.insert(aPhoto());
    const result = await f.upload.execute({ ...f.command, bytes: JPEG });
    expect(!result.ok && result.error.code).toBe('too_many_photos');
  });

  it('si no se puede guardar la fila, borra el fichero subido', async () => {
    const f = fixture();
    f.photos.insert = () => Promise.reject(new Error('db down'));
    await expect(f.upload.execute({ ...f.command, bytes: JPEG })).rejects.toThrow('db down');
    expect(f.storage.files.size).toBe(0);
  });
});

describe('ListPhotos y DeletePhoto', () => {
  it('lista las fotos del ítem propio con URL nueva y borra fichero y fila', async () => {
    const f = fixture();
    const photo = aPhoto();
    await f.photos.insert(photo);
    await f.storage.put(photo.storageKey, JPEG, 'image/webp');
    const list = new ListPhotos(items, f.photos, f.storage, f.clock, 120);
    const remove = new DeletePhoto(items, f.photos, f.storage);

    const listed = await list.execute(f.command);
    expect(listed.ok && listed.value.map((v) => v.url)).toEqual([
      `https://storage.test/${photo.storageKey}?ttl=120`,
    ]);
    const foreign = await list.execute({ ...f.command, userId: BOB });
    expect(!foreign.ok && foreign.error.code).toBe('item_not_found');

    const missing = await remove.execute({ ...f.command, photoId: 'nope' });
    expect(!missing.ok && missing.error.code).toBe('photo_not_found');
    expect((await remove.execute({ ...f.command, photoId: photo.id })).ok).toBe(true);
    expect(f.storage.files.size).toBe(0);
    expect(await f.photos.countByItem(PHOTO_ITEM)).toBe(0);
  });

  it('si el almacenamiento falla al borrar, la foto se queda para reintentar', async () => {
    const f = fixture();
    const photo = aPhoto();
    await f.photos.insert(photo);
    f.storage.failingDeletes.add(photo.storageKey);
    const remove = new DeletePhoto(items, f.photos, f.storage);
    await expect(remove.execute({ ...f.command, photoId: photo.id })).rejects.toThrow();
    expect(await f.photos.countByItem(PHOTO_ITEM)).toBe(1);
  });
});

describe('PurgeOrphanPhotos', () => {
  it('borra fichero y fila de las fotos de ítems borrados y reintenta las que fallan', async () => {
    const f = fixture();
    const [gone, stuck, alive] = [aPhoto(), aPhoto(), aPhoto({ itemId: 'other-item' })];
    for (const photo of [gone, stuck, alive]) {
      await f.photos.insert(photo);
      await f.storage.put(photo.storageKey, JPEG, 'image/webp');
    }
    f.photos.orphan(PHOTO_ITEM);
    f.storage.failingDeletes.add(stuck.storageKey);

    const purge = new PurgeOrphanPhotos(f.photos, f.storage, 50);
    expect(await purge.execute()).toEqual({ purged: 1, failed: 1 });
    expect([...f.storage.files.keys()].sort()).toEqual([stuck.storageKey, alive.storageKey].sort());

    f.storage.failingDeletes.clear();
    expect(await purge.execute()).toEqual({ purged: 1, failed: 0 });
    expect([...f.storage.files.keys()]).toEqual([alive.storageKey]);
  });
});

describe('TagPhoto', () => {
  it('marca componente y defectos de una foto propia, y los puede quitar', async () => {
    const f = fixture();
    const photo = aPhoto();
    await f.photos.insert(photo);
    const tag = new TagPhoto(items, f.photos, f.storage, f.clock, 120);

    const marked = await tag.execute({
      ...f.command,
      photoId: photo.id,
      component: 'box',
      defects: ['dented'],
    });
    expect(marked.ok && marked.value.photo.toProps()).toMatchObject({
      component: 'box',
      defects: ['dented'],
    });
    const stored = await f.photos.findOwned(photo.id, PHOTO_ITEM, PHOTO_OWNER);
    expect(stored?.toProps()).toMatchObject({ component: 'box', defects: ['dented'] });

    const cleared = await tag.execute({
      ...f.command,
      photoId: photo.id,
      component: null,
      defects: [],
    });
    expect(cleared.ok && cleared.value.photo.toProps()).toMatchObject({ component: null });
  });

  it('rechaza claves raras, repetidas o demasiadas, y fotos o ítems ajenos', async () => {
    const f = fixture();
    const photo = aPhoto();
    await f.photos.insert(photo);
    const tag = new TagPhoto(items, f.photos, f.storage, f.clock, 120);
    const base = { ...f.command, photoId: photo.id, component: null, defects: [] as string[] };

    const bad = await tag.execute({ ...base, component: 'Caja!', defects: ['a', 'a'] });
    expect(!bad.ok && bad.error.code).toBe('validation_failed');
    const many = await tag.execute({
      ...base,
      defects: Array.from({ length: 11 }, (_, i) => `d${String(i)}`),
    });
    expect(many.ok).toBe(false);
    expect(((await tag.execute({ ...base, userId: BOB })) as { ok: boolean }).ok).toBe(false);
    const missing = await tag.execute({ ...base, photoId: 'nope' });
    expect(!missing.ok && missing.error.code).toBe('photo_not_found');
  });
});
