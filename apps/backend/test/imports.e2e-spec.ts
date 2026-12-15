import {
  collectionSchema,
  importJobSchema,
  importRowSchema,
  itemPageSchema,
  problemDetailsSchema,
} from '@gestocolecciones/contracts';
import { PS2 } from '../src/modules/catalog/testing/platform.fixtures.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

describe('Importación CSV (e2e)', () => {
  let t: TestApp;
  let ada: { authorization: string };
  let collectionUrl: string;

  beforeAll(async () => {
    t = await createTestApp();
    ada = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000001',
      email: 'ada@example.com',
    });
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/v1/collections',
      headers: ada,
      payload: { typeId: 'videogames', name: 'Retro' },
    });
    collectionUrl = `/api/v1/collections/${collectionSchema.parse(res.json()).id}`;
  });

  afterAll(async () => {
    await t.close();
  });

  const upload = (csv: string, headers: Record<string, string> = ada) =>
    t.app.inject({
      method: 'POST',
      url: `${collectionUrl}/imports?fileName=juegos.csv`,
      headers: { ...headers, 'content-type': 'text/csv' },
      payload: csv,
    });

  it('descarga la plantilla con las columnas de la colección', async () => {
    const res = await t.app.inject({
      method: 'GET',
      url: `${collectionUrl}/imports/template`,
      headers: ada,
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    const header = res.body.replace('﻿', '').trim().split(',');
    expect(header.slice(0, 3)).toEqual(['title', 'barcode', 'platform']);
    expect(header).toContain('region');
  });

  it('sube, identifica, revisa, confirma y deshace', async () => {
    const started = await upload(
      [
        'Título;Plataforma;Código de barras;Precio;Algo más',
        'Shadow of the Colossus;PS2;711719;19,95;x',
        'Ico;PlayStation 2;;10;',
        'Inventado;PS2;;;',
        'Roto;Dreamcast;;;',
      ].join('\n'),
    );
    expect(started.statusCode).toBe(202);
    const job = importJobSchema.parse(started.json());
    // La cola de los tests identifica al momento.
    expect(job.status).toBe('identifying');
    const importUrl = `${collectionUrl}/imports/${job.id}`;

    const review = importJobSchema.parse(
      (await t.app.inject({ method: 'GET', url: importUrl, headers: ada })).json(),
    );
    expect(review).toMatchObject({
      status: 'review',
      fileName: 'juegos.csv',
      totalRows: 4,
      identifiedRows: 4,
      ignoredColumns: ['Algo más'],
    });
    expect(review.rows.map((r) => [r.title, r.match])).toEqual([
      ['Shadow of the Colossus', 'matched'],
      ['Ico', 'matched'],
      ['Inventado', 'unmatched'],
      ['Roto', 'invalid'],
    ]);

    const skip = await t.app.inject({
      method: 'PUT',
      url: `${importUrl}/rows/4/selection`,
      headers: ada,
      payload: { selection: { kind: 'skip' } },
    });
    expect(importRowSchema.parse(skip.json()).selection).toEqual({ kind: 'skip' });
    const invalidRow = await t.app.inject({
      method: 'PUT',
      url: `${importUrl}/rows/5/selection`,
      headers: ada,
      payload: { selection: { kind: 'manual' } },
    });
    expect(invalidRow.statusCode).toBe(409);
    const unknownLine = await t.app.inject({
      method: 'PUT',
      url: `${importUrl}/rows/abc/selection`,
      headers: ada,
      payload: { selection: { kind: 'skip' } },
    });
    expect(unknownLine.statusCode).toBe(404);

    const confirmed = await t.app.inject({
      method: 'POST',
      url: `${importUrl}/confirm`,
      headers: ada,
      payload: { unresolved: 'manual' },
    });
    expect(confirmed.statusCode).toBe(202);
    const done = importJobSchema.parse(
      (await t.app.inject({ method: 'GET', url: importUrl, headers: ada })).json(),
    );
    expect(done).toMatchObject({ status: 'completed', importedRows: 2, processedRows: 4 });
    expect(done.undoableUntil).not.toBeNull();

    const items = itemPageSchema.parse(
      (await t.app.inject({ method: 'GET', url: `${collectionUrl}/items`, headers: ada })).json(),
    );
    expect(items.items.map((i) => [i.title, i.platformId, i.purchasePrice?.amountMinor])).toEqual(
      expect.arrayContaining([
        ['Shadow of the Colossus', PS2.id, 1995],
        ['Ico', PS2.id, 1000],
      ]),
    );
    expect(items.items.find((i) => i.title === 'Ico')?.source).toBe('igdb');

    const again = await t.app.inject({
      method: 'POST',
      url: `${importUrl}/confirm`,
      headers: ada,
      payload: { unresolved: 'skip' },
    });
    expect(again.statusCode).toBe(202);
    expect(t.importQueue.enqueued.filter((name) => name === `run:${job.id}`)).toHaveLength(1);

    const undone = await t.app.inject({ method: 'POST', url: `${importUrl}/undo`, headers: ada });
    expect(importJobSchema.parse(undone.json()).status).toBe('undone');
    const after = itemPageSchema.parse(
      (await t.app.inject({ method: 'GET', url: `${collectionUrl}/items`, headers: ada })).json(),
    );
    expect(after.items).toEqual([]);
  });

  it('explica por qué no acepta un fichero', async () => {
    const noTitle = await upload('platform\nPS2');
    expect(noTitle.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(noTitle.json()).errors).toEqual([
      { path: 'file', code: 'missing_title_column' },
    ]);
    const json = await t.app.inject({
      method: 'POST',
      url: `${collectionUrl}/imports`,
      headers: ada,
      payload: { title: 'Ico' },
    });
    expect(problemDetailsSchema.parse(json.json()).errors).toEqual([
      { path: 'file', code: 'empty_file' },
    ]);
    const huge = await upload(`title\n${'x'.repeat(6 * 1024 * 1024)}`);
    expect(huge.statusCode).toBe(413);
  });

  it('aislamiento: otra persona no ve ni toca la importación', async () => {
    const started = importJobSchema.parse((await upload('title\nIco')).json());
    const bob = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000002',
      email: 'bob@example.com',
    });
    const res = await t.app.inject({
      method: 'GET',
      url: `${collectionUrl}/imports/${started.id}`,
      headers: bob,
    });
    expect(res.statusCode).toBe(404);
    expect((await upload('title\nIco', bob)).statusCode).toBe(404);
  });
});
