import {
  collectionSchema,
  itemSchema,
  MAX_PHOTOS_PER_ITEM,
  PHOTO_MAX_BYTES,
  photoListSchema,
  photoSchema,
  problemDetailsSchema,
} from '@gestocolecciones/contracts';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { LocalPhotoStorage } from '../src/modules/media/infrastructure/storage/local-photo-storage.js';
import { UrlSigner } from '../src/modules/media/infrastructure/storage/url-signer.js';
import { FixedClock } from '../src/shared-kernel/testing/fixed-clock.js';
import { signInAs } from './support/auth.js';
import { aCollectionRequest, aGameRequest } from './support/collections.mother.js';
import { ADA } from './support/personas.js';
import { createTestApp, type TestApp } from './support/test-app.js';

/** JPEG real con EXIF de cámara, para comprobar que se guarda reprocesado. */
const jpeg = async (): Promise<Buffer> =>
  sharp({ create: { width: 320, height: 240, channels: 3, background: '#3a7' } })
    .jpeg()
    .withExifMerge({ IFD0: { Make: 'CamaraSecreta' } })
    .toBuffer();

describe('Fotos de los ítems (e2e)', () => {
  let t: TestApp;
  let ada: { authorization: string };
  let photosUrl: string;

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, ADA);
    const collection = collectionSchema.parse(
      (
        await t.app.inject({
          method: 'POST',
          url: '/api/v1/collections',
          headers: ada,
          payload: aCollectionRequest(),
        })
      ).json(),
    );
    const item = itemSchema.parse(
      (
        await t.app.inject({
          method: 'POST',
          url: `/api/v1/collections/${collection.id}/items`,
          headers: ada,
          payload: aGameRequest(),
        })
      ).json(),
    );
    photosUrl = `/api/v1/collections/${collection.id}/items/${item.id}/photos`;
  });

  afterEach(async () => {
    await t.close();
  });

  const upload = (body: Buffer, contentType = 'image/jpeg') =>
    t.app.inject({
      method: 'POST',
      url: photosUrl,
      headers: { ...ada, 'content-type': contentType },
      payload: body,
    });

  it('sube una foto, la guarda reprocesada en WebP sin EXIF y la lista con URL firmada', async () => {
    const res = await upload(await jpeg(), 'application/octet-stream');

    expect(res.statusCode).toBe(201);
    const photo = photoSchema.parse(res.json());
    expect(photo).toMatchObject({ contentType: 'image/webp', width: 320, height: 240 });
    const [stored] = [...t.photoStorage.files.values()];
    expect(stored?.contentType).toBe('image/webp');
    expect(Buffer.from(stored?.bytes ?? []).includes('CamaraSecreta')).toBe(false);
    expect((await sharp(stored?.bytes).metadata()).exif).toBeUndefined();

    const list = photoListSchema.parse(
      (await t.app.inject({ method: 'GET', url: photosUrl, headers: ada })).json(),
    );
    expect(list.items.map((p) => p.id)).toEqual([photo.id]);
    expect(list.items[0]?.url).toMatch(/^https:\/\/storage\.test\/[0-9a-f]{32}\.webp\?ttl=300$/);

    const removed = await t.app.inject({
      method: 'DELETE',
      url: `${photosUrl}/${photo.id}`,
      headers: ada,
    });
    expect(removed.statusCode).toBe(204);
    expect(t.photoStorage.files.size).toBe(0);
  });

  it('marca el componente y los defectos de una foto, y se ven al listarla', async () => {
    const photo = photoSchema.parse((await upload(await jpeg())).json());
    expect(photo).toMatchObject({ component: null, defects: [] });
    const patch = (payload: object, headers = ada, id = photo.id) =>
      t.app.inject({ method: 'PATCH', url: `${photosUrl}/${id}`, headers, payload });

    const tagged = await patch({ component: 'box', defects: ['dented', 'faded'] });
    expect(tagged.statusCode).toBe(200);
    expect(photoSchema.parse(tagged.json())).toMatchObject({
      component: 'box',
      defects: ['dented', 'faded'],
    });
    const list = photoListSchema.parse(
      (await t.app.inject({ method: 'GET', url: photosUrl, headers: ada })).json(),
    );
    expect(list.items[0]).toMatchObject({ component: 'box', defects: ['dented', 'faded'] });

    expect((await patch({ component: 'Caja!', defects: [] })).statusCode).toBe(400);
    expect((await patch({ component: null, defects: ['a', 'a'] })).statusCode).toBe(400);
    expect((await patch({ component: null })).statusCode).toBe(400);
    expect((await patch({ component: null, defects: [], extra: 1 })).statusCode).toBe(400);
    expect(
      (await patch({ component: null, defects: [] }, ada, '00000000-0000-7000-8000-0000000000aa'))
        .statusCode,
    ).toBe(404);
    expect((await patch({ component: null, defects: [] }, {} as typeof ada)).statusCode).toBe(401);
  });

  it('rechaza por su firma lo que no es una imagen aunque diga serlo', async () => {
    const res = await upload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'image/png');
    expect(res.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(res.json()).errors).toEqual([
      { path: 'file', code: 'unsupported_type' },
    ]);

    const json = await t.app.inject({
      method: 'POST',
      url: photosUrl,
      headers: ada,
      payload: { image: 'no' },
    });
    expect(problemDetailsSchema.parse(json.json()).errors).toEqual([
      { path: 'file', code: 'unsupported_type' },
    ]);
  });

  it('rechaza ficheros de más de 5 MB con 413', async () => {
    const big = Buffer.alloc(PHOTO_MAX_BYTES + 1, 0xff);
    const res = await upload(big);
    expect(res.statusCode).toBe(413);
    expect(problemDetailsSchema.parse(res.json()).code).toBe('payload_too_large');
  });

  it(`no admite más de ${String(MAX_PHOTOS_PER_ITEM)} fotos por ítem`, async () => {
    const body = await jpeg();
    for (let i = 0; i < MAX_PHOTOS_PER_ITEM; i++) expect((await upload(body)).statusCode).toBe(201);
    const res = await upload(body);
    expect(res.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(res.json()).code).toBe('too_many_photos');
  });

  it('las fotos piden token y la ruta de ficheros locales no sirve nada sin firma', async () => {
    expect((await t.app.inject({ method: 'GET', url: photosUrl })).statusCode).toBe(401);
    const file = await t.app.inject({
      method: 'GET',
      url: '/api/v1/media/0123456789abcdef0123456789abcdef.webp?expires=9999999999&signature=x',
    });
    expect(file.statusCode).toBe(404);
  });

  describe('con almacenamiento en disco', () => {
    let dir: string;
    let clock: FixedClock;

    beforeEach(async () => {
      await t.close();
      dir = await mkdtemp(join(tmpdir(), 'photos-e2e-'));
      clock = new FixedClock(new Date());
      t = await createTestApp({
        photoStorage: new LocalPhotoStorage(dir, new UrlSigner('k'.repeat(32)), clock),
      });
      ada = await signInAs(t, ADA);
      const collection = collectionSchema.parse(
        (
          await t.app.inject({
            method: 'POST',
            url: '/api/v1/collections',
            headers: ada,
            payload: aCollectionRequest(),
          })
        ).json(),
      );
      const item = itemSchema.parse(
        (
          await t.app.inject({
            method: 'POST',
            url: `/api/v1/collections/${collection.id}/items`,
            headers: ada,
            payload: aGameRequest(),
          })
        ).json(),
      );
      photosUrl = `/api/v1/collections/${collection.id}/items/${item.id}/photos`;
    });

    afterEach(async () => {
      await rm(dir, { recursive: true, force: true });
    });

    it('la URL firmada sirve la imagen sin token hasta que caduca', async () => {
      const photo = photoSchema.parse((await upload(await jpeg())).json());
      expect(photo.url).toMatch(/^\/api\/v1\/media\/[0-9a-f]{32}\.webp\?expires=\d+&signature=/);

      const file = await t.app.inject({ method: 'GET', url: photo.url });
      expect(file.statusCode).toBe(200);
      expect(file.headers['content-type']).toBe('image/webp');
      expect(file.headers['x-content-type-options']).toBe('nosniff');
      expect((await sharp(file.rawPayload).metadata()).format).toBe('webp');

      const tampered = await t.app.inject({ method: 'GET', url: `${photo.url}x` });
      expect(tampered.statusCode).toBe(404);
      clock.advance(301_000);
      expect((await t.app.inject({ method: 'GET', url: photo.url })).statusCode).toBe(404);
    });
  });
});
