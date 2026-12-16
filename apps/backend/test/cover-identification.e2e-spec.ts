import {
  COVER_PHOTO_MAX_BYTES,
  COVER_SCANS_PER_DAY_DEFAULT,
  coverIdentificationSchema,
  problemDetailsSchema,
} from '@gestocolecciones/contracts';
import sharp from 'sharp';
import { CatalogEntry } from '../src/modules/catalog/index.js';
import { PS2 } from '../src/modules/catalog/testing/platform.fixtures.js';
import { SHADOW_OF_THE_COLOSSUS } from '../src/modules/metadata/testing/game.fixtures.js';
import { signInAs } from './support/auth.js';
import { ADA } from './support/personas.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const URL = '/api/v1/metadata/cover-identifications';

const photo = (): Promise<Buffer> =>
  sharp({ create: { width: 300, height: 400, channels: 3, background: '#224' } })
    .jpeg()
    .toBuffer();

describe('Identificación de juegos por la foto de la portada (e2e)', () => {
  let t: TestApp;
  let headers: { authorization: string };

  beforeEach(async () => {
    t = await createTestApp();
    headers = await signInAs(t, ADA);
    t.ocr.lines = [
      { text: 'PlayStation 2', confidence: 92, height: 20, top: 10 },
      { text: 'SHADOW OF THE', confidence: 91, height: 60, top: 300 },
      { text: 'COLOSSUS', confidence: 95, height: 70, top: 380 },
    ];
  });

  afterEach(async () => {
    await t.close();
  });

  const send = (body: Buffer, auth: object = headers, contentType = 'image/jpeg') =>
    t.app.inject({
      method: 'POST',
      url: URL,
      headers: { ...auth, 'content-type': contentType },
      payload: body,
    });

  it('exige sesión', async () => {
    expect((await send(await photo(), {})).statusCode).toBe(401);
  });

  it('lee la portada, reconoce la plataforma y devuelve los juegos que encajan', async () => {
    const res = await send(await photo());

    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const body = coverIdentificationSchema.parse(res.json());
    expect(body).toMatchObject({
      query: 'SHADOW OF THE COLOSSUS',
      platformId: PS2.id,
      provider: 'igdb',
      source: 'provider',
      items: [{ externalId: SHADOW_OF_THE_COLOSSUS.externalId }],
    });
    expect(body.items[0]?.sourceUrl).toBe(SHADOW_OF_THE_COLOSSUS.sourceUrl);
  });

  it('si el juego ya está en el catálogo compartido lo propone sin preguntar al proveedor', async () => {
    const entry = CatalogEntry.restore({
      id: '01940000-0000-7000-8000-00000000e001',
      typeId: 'videogames',
      kind: 'game',
      title: 'Shadow of the Colossus',
      data: { releaseDate: '2005-10-18', platformIds: [PS2.id], coverUrl: null },
      externalRefs: [
        { provider: 'igdb', externalId: '1001', url: 'https://www.igdb.com/games/sotc' },
      ],
      fetchedAt: null,
    });
    await t.catalogEntries.insertOrGetExisting(entry);
    t.metadata.calls.length = 0;

    const res = await send(await photo());
    const details = await t.app.inject({
      method: 'GET',
      url: '/api/v1/metadata/games/igdb/1001',
      headers,
    });

    expect(coverIdentificationSchema.parse(res.json())).toMatchObject({
      source: 'catalog',
      provider: 'igdb',
      items: [
        { externalId: '1001', releaseYear: 2005, sourceUrl: 'https://www.igdb.com/games/sotc' },
      ],
    });
    expect(details.statusCode).toBe(200);
    expect(t.metadata.calls).toEqual([]);
  });

  it('acepta la foto como application/octet-stream', async () => {
    const res = await send(await photo(), headers, 'application/octet-stream');

    expect(res.statusCode).toBe(200);
  });

  it('rechaza lo que no es una imagen con un código traducible', async () => {
    const res = await send(Buffer.from('no soy una foto'), headers, 'application/octet-stream');

    expect(res.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(res.json()).errors?.[0]).toMatchObject({
      path: 'photo',
      code: 'unsupported_type',
    });
    expect(t.ocr.calls).toBe(0);
  });

  it('rechaza las fotos de más tamaño del permitido', async () => {
    const big = Buffer.concat([await photo(), Buffer.alloc(COVER_PHOTO_MAX_BYTES)]);

    const res = await send(big);

    expect(res.statusCode).toBe(400);
    expect(t.ocr.calls).toBe(0);
  });

  it('agotado el cupo diario responde 429 con su código', async () => {
    const image = await photo();
    const statuses: number[] = [];
    // Un minuto entre fotos para que no salte el límite por minuto, solo el diario.
    for (let i = 0; i < COVER_SCANS_PER_DAY_DEFAULT; i++) {
      statuses.push((await send(image)).statusCode);
      t.clock.advance(61_000);
    }

    const last = await send(image);

    expect(statuses.every((code) => code === 200)).toBe(true);
    expect(last.statusCode).toBe(429);
    expect(problemDetailsSchema.parse(last.json()).code).toBe('cover.daily_limit');
    expect(last.headers['retry-after']).toBeDefined();
    expect(t.ocr.calls).toBe(COVER_SCANS_PER_DAY_DEFAULT);
  });

  it('si el OCR no responde, 503 con su código y el alta manual sigue disponible', async () => {
    t.ocr.failing = true;

    const res = await send(await photo());

    expect(res.statusCode).toBe(503);
    expect(problemDetailsSchema.parse(res.json()).code).toBe('cover.ocr_unavailable');
  });
});
