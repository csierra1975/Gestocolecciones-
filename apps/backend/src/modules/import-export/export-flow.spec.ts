import { NotFoundError } from '../../shared-kernel/domain/domain-error.js';
import { err } from '../../shared-kernel/domain/result.js';
import { FixedClock } from '../../shared-kernel/testing/fixed-clock.js';
import { SequentialIdGenerator } from '../../shared-kernel/testing/sequential-id-generator.js';
import {
  DownloadExport,
  fileNameOf,
  GetExport,
  RunExport,
  StartExport,
} from './application/export.use-cases.js';
import type { ExportFileFormat } from './application/ports/export-file-format.js';
import { EXPORT_DOWNLOAD_MS, type ExportFormatName } from './domain/export-job.js';
import { CsvExportFormat } from './infrastructure/formats/csv-export-format.js';
import { CsvImportFormat } from './infrastructure/formats/csv-import-format.js';
import { JsonExportFormat } from './infrastructure/formats/json-export-format.js';
import { anExportItem, FakeExportSource } from './testing/fake-export-source.js';
import { PS2_ID, TARGET_COLLECTION, TARGET_OWNER } from './testing/fake-import-target.js';
import { InMemoryExportJobRepository } from './testing/in-memory-export-job-repository.js';
import { InlineImportQueue } from './testing/inline-import-queue.js';

const NOW = new Date('2026-03-01T10:00:00.000Z');
const BOB = '00000000-0000-7000-8000-000000000002';

function setup() {
  const clock = new FixedClock(NOW);
  const source = new FakeExportSource();
  const jobs = new InMemoryExportJobRepository();
  const formats = new Map<ExportFormatName, ExportFileFormat>([
    ['csv', new CsvExportFormat()],
    ['json', new JsonExportFormat()],
  ]);
  const queue = new InlineImportQueue();
  const run = new RunExport({ source, jobs, formats, clock });
  queue.bind({
    identify: () => Promise.resolve(),
    run: () => Promise.resolve(),
    export: (id) => run.execute(id),
  });
  const ids = new SequentialIdGenerator();
  return {
    clock,
    source,
    jobs,
    queue,
    start: new StartExport({ source, jobs, queue, ids, clock }),
    get: new GetExport(jobs),
    download: new DownloadExport(jobs, formats, clock),
  };
}

const query = (exportId: string, userId = TARGET_OWNER) => ({
  userId,
  collectionId: TARGET_COLLECTION,
  exportId,
});

describe('Exportación de una colección', () => {
  it('prepara el CSV en segundo plano y lo deja descargar 24 horas', async () => {
    const f = setup();
    f.queue.paused = true;
    f.source.stored.push(
      anExportItem({ title: 'Ico', platformId: PS2_ID }),
      anExportItem({ title: 'Zelda' }),
    );

    const started = await f.start.execute({
      userId: TARGET_OWNER,
      collectionId: TARGET_COLLECTION,
      format: 'csv',
    });
    if (!started.ok) throw new Error('debería empezar');
    const id = started.value.id;
    expect(started.value.status).toBe('preparing');
    const early = await f.download.execute(query(id));
    expect(early.ok ? null : early.error.code).toBe('export_not_ready');

    await f.queue.drain();
    const job = await f.get.execute(query(id));
    expect(job.ok && job.value.toProps()).toMatchObject({
      status: 'ready',
      itemCount: 2,
      fileName: 'mis-juegos-2026-03-01.csv',
    });

    const file = await f.download.execute(query(id));
    if (!file.ok) throw new Error('debería descargarse');
    expect(file.value.contentType).toBe('text/csv; charset=utf-8');
    const text = new TextDecoder().decode(file.value.content);
    // Con BOM (TextDecoder lo quita al leer).
    expect([...file.value.content.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(text.startsWith('title,barcode,platform,kind')).toBe(true);
    expect(text).toContain('Ico,,PlayStation 2,game,owned,1');
    expect(text).toContain('Zelda,,,game');

    f.clock.advance(EXPORT_DOWNLOAD_MS);
    const expired = await f.download.execute(query(id));
    expect(expired.ok ? null : expired.error.code).toBe('export_not_found');
  });

  it('el CSV neutraliza las celdas que una hoja de cálculo ejecutaría como fórmula', async () => {
    const f = setup();
    f.source.stored.push(anExportItem({ title: '=HYPERLINK("http://x","clic")' }));
    const started = await f.start.execute({
      userId: TARGET_OWNER,
      collectionId: TARGET_COLLECTION,
      format: 'csv',
    });
    if (!started.ok) throw new Error('debería empezar');
    await f.queue.drain();
    const file = await f.download.execute(query(started.value.id));
    if (!file.ok) throw new Error('debería descargarse');
    const text = new TextDecoder().decode(file.value.content);
    expect(text).toContain(`"'=HYPERLINK(""http://x"",""clic"")"`);
    const reimported = new CsvImportFormat().parse(file.value.content, 10);
    expect(reimported.ok && reimported.value.records[0]?.[0]).toBe('=HYPERLINK("http://x","clic")');
  });

  it('el JSON lleva la colección, sus campos propios y los ítems completos', async () => {
    const f = setup();
    f.source.stored.push(
      anExportItem({
        platformId: PS2_ID,
        purchasePrice: { amountMinor: 1995, currency: 'EUR' },
        customValues: { cf_shelf0001: 'o_top00001' },
      }),
    );
    const started = await f.start.execute({
      userId: TARGET_OWNER,
      collectionId: TARGET_COLLECTION,
      format: 'json',
    });
    if (!started.ok) throw new Error('debería empezar');
    const file = await f.download.execute(query(started.value.id));
    if (!file.ok) throw new Error('debería descargarse');
    const body = JSON.parse(new TextDecoder().decode(file.value.content)) as {
      collection: { name: string; customFields: { key: string; label: string }[] };
      items: Record<string, unknown>[];
    };
    expect(body).toMatchObject({
      format: 'gestocolecciones-export',
      version: 1,
      exportedAt: NOW.toISOString(),
      collection: { name: 'Mis juegos', type: 'videogames', currency: 'EUR' },
    });
    expect(body.collection.customFields.map((field) => field.label)).toEqual(['Tasación', 'Balda']);
    expect(body.items[0]).toMatchObject({
      title: 'Ico',
      platform: 'PlayStation 2',
      purchasePrice: { amount: '19.95', amountMinor: 1995, currency: 'EUR' },
      customValues: { cf_shelf0001: 'o_top00001' },
    });
  });

  it('solo la dueña puede pedirla, verla y descargarla', async () => {
    const f = setup();
    const denied = await f.start.execute({
      userId: BOB,
      collectionId: TARGET_COLLECTION,
      format: 'csv',
    });
    expect(denied.ok ? null : denied.error.code).toBe('collection_not_found');

    const started = await f.start.execute({
      userId: TARGET_OWNER,
      collectionId: TARGET_COLLECTION,
      format: 'csv',
    });
    if (!started.ok) throw new Error('debería empezar');
    const seen = await f.get.execute(query(started.value.id, BOB));
    expect(seen.ok ? null : seen.error.code).toBe('export_not_found');
    const file = await f.download.execute(query(started.value.id, BOB));
    expect(file.ok ? null : file.error.code).toBe('export_not_found');
  });

  it('si la colección ya no existe, la exportación falla; y borra las caducadas', async () => {
    const f = setup();
    f.queue.paused = true;
    const old = await f.start.execute({
      userId: TARGET_OWNER,
      collectionId: TARGET_COLLECTION,
      format: 'csv',
    });
    const next = await f.start.execute({
      userId: TARGET_OWNER,
      collectionId: TARGET_COLLECTION,
      format: 'json',
    });
    if (!old.ok || !next.ok) throw new Error('deberían empezar');
    await f.queue.drain();

    f.clock.advance(EXPORT_DOWNLOAD_MS);
    const third = await f.start.execute({
      userId: TARGET_OWNER,
      collectionId: TARGET_COLLECTION,
      format: 'csv',
    });
    if (!third.ok) throw new Error('debería empezar');
    vi.spyOn(f.source, 'collection').mockResolvedValue(
      err(new NotFoundError('collection_not_found')),
    );
    await f.queue.drain();

    expect(await f.jobs.findById(old.value.id)).toBeNull();
    expect((await f.jobs.findById(third.value.id))?.status).toBe('failed');
  });

  it('el nombre del fichero sale del nombre de la colección', () => {
    const date = new Date('2026-03-01T23:00:00.000Z');
    expect(fileNameOf('Mis Juegos Retro', date, 'csv')).toBe('mis-juegos-retro-2026-03-01.csv');
    expect(fileNameOf('Cámara «Ñ» 日本', date, 'json')).toBe('camara-n-2026-03-01.json');
    expect(fileNameOf('日本', date, 'json')).toBe('coleccion-2026-03-01.json');
  });
});
