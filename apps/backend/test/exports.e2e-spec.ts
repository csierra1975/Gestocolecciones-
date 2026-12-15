import {
  collectionSchema,
  exportJobSchema,
  importJobSchema,
  itemPageSchema,
  problemDetailsSchema,
} from '@gestocolecciones/contracts';
import { signInAs } from './support/auth.js';
import { aConsoleRequest, aGameRequest } from './support/collections.mother.js';
import { createTestApp, type TestApp } from './support/test-app.js';

describe('Exportación CSV y JSON (e2e)', () => {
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
      payload: { typeId: 'videogames', name: 'Mis Juegos' },
    });
    collectionUrl = `/api/v1/collections/${collectionSchema.parse(res.json()).id}`;
    for (const payload of [aGameRequest({ title: '=HYPERLINK("x")' }), aConsoleRequest()]) {
      await t.app.inject({ method: 'POST', url: `${collectionUrl}/items`, headers: ada, payload });
    }
  });

  afterAll(async () => {
    await t.close();
  });

  const startExport = async (format: string) => {
    const res = await t.app.inject({
      method: 'POST',
      url: `${collectionUrl}/exports`,
      headers: ada,
      payload: { format },
    });
    return res;
  };

  it('prepara el CSV, lo descarga y se puede volver a importar', async () => {
    t.importQueue.paused = true;
    const started = await startExport('csv');
    expect(started.statusCode).toBe(202);
    const job = exportJobSchema.parse(started.json());
    expect(job.status).toBe('preparing');
    const exportUrl = `${collectionUrl}/exports/${job.id}`;

    const early = await t.app.inject({ method: 'GET', url: `${exportUrl}/file`, headers: ada });
    expect(early.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(early.json()).code).toBe('export_not_ready');

    await t.importQueue.drain();
    t.importQueue.paused = false;
    const ready = exportJobSchema.parse(
      (await t.app.inject({ method: 'GET', url: exportUrl, headers: ada })).json(),
    );
    expect(ready).toMatchObject({ status: 'ready', itemCount: 2, format: 'csv' });
    expect(ready.fileName).toMatch(/^mis-juegos-\d{4}-\d{2}-\d{2}\.csv$/);

    const file = await t.app.inject({ method: 'GET', url: `${exportUrl}/file`, headers: ada });
    expect(file.statusCode).toBe(200);
    expect(file.headers['content-type']).toContain('text/csv');
    expect(file.headers['content-disposition']).toBe(`attachment; filename="${ready.fileName}"`);
    expect(file.headers['cache-control']).toBe('private, no-store');
    expect(file.body).toContain(`"'=HYPERLINK(""x"")"`);
    expect(file.body).toContain('Nintendo Switch OLED');

    // Viaje de vuelta: el mismo fichero se importa en la colección sin errores de lectura.
    const reimported = importJobSchema.parse(
      (
        await t.app.inject({
          method: 'POST',
          url: `${collectionUrl}/imports?fileName=${ready.fileName}`,
          headers: { ...ada, 'content-type': 'text/csv' },
          payload: file.rawPayload,
        })
      ).json(),
    );
    expect(reimported.totalRows).toBe(2);
    const reviewed = importJobSchema.parse(
      (
        await t.app.inject({
          method: 'GET',
          url: `${collectionUrl}/imports/${reimported.id}`,
          headers: ada,
        })
      ).json(),
    );
    expect(reviewed.rows.flatMap((row) => row.issues)).toEqual([]);
    expect(reviewed.ignoredColumns).toEqual([]);
    expect(reviewed.rows.map((row) => row.title)).toEqual([
      '=HYPERLINK("x")',
      'Nintendo Switch OLED',
    ]);
  });

  it('el JSON lleva cada ítem con todos sus datos', async () => {
    const job = exportJobSchema.parse((await startExport('json')).json());
    const file = await t.app.inject({
      method: 'GET',
      url: `${collectionUrl}/exports/${job.id}/file`,
      headers: ada,
    });
    expect(file.statusCode).toBe(200);
    expect(file.headers['content-type']).toContain('application/json');
    const body = file.json<{ collection: { name: string }; items: { title: string }[] }>();
    const items = itemPageSchema.parse(
      (await t.app.inject({ method: 'GET', url: `${collectionUrl}/items`, headers: ada })).json(),
    );
    expect(body.collection.name).toBe('Mis Juegos');
    expect(body.items).toHaveLength(items.items.length);
    expect(body.items[0]).toMatchObject({
      title: '=HYPERLINK("x")',
      platform: 'PlayStation 2',
      purchasePrice: { amount: '29.95', currency: 'EUR' },
      condition: 'very_good',
    });
  });

  it('rechaza un formato que no existe', async () => {
    const res = await startExport('xlsx');
    expect(res.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(res.json()).code).toBe('validation_failed');
  });
});
