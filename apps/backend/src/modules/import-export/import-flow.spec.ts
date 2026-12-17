import { FixedClock } from '../../shared-kernel/testing/fixed-clock.js';
import { SequentialIdGenerator } from '../../shared-kernel/testing/sequential-id-generator.js';
import { IMPORT_UNDO_MS } from './domain/import-job.js';
import { CsvImportFormat } from './infrastructure/formats/csv-import-format.js';
import { FakeGameFinder } from './testing/fake-game-finder.js';
import {
  FakeImportTarget,
  PS2_ID,
  SWITCH_ID,
  TARGET_COLLECTION,
  TARGET_OWNER,
} from './testing/fake-import-target.js';
import { InMemoryBarcodeIndex } from './testing/in-memory-barcode-index.js';
import { InMemoryImportJobRepository } from './testing/in-memory-import-job-repository.js';
import { InlineImportQueue } from './testing/inline-import-queue.js';
import { GetImportTemplate } from './application/get-import-template.use-case.js';
import { IdentifyImport, scoreCandidates } from './application/identify-import.use-case.js';
import {
  ConfirmImport,
  GetImport,
  SelectImportRow,
  UndoImport,
} from './application/review-import.use-cases.js';
import { RunImport } from './application/run-import.use-case.js';
import { StartImport } from './application/start-import.use-case.js';
import { schemaOf } from './application/import-schema-builder.js';
import type { Collection } from '../collections/index.js';
import { createTypeRegistry, type CollectionTypeDefinition } from '../type-system/index.js';

const game = (externalId: string, title: string, platformIds: string[]) => ({
  provider: 'igdb',
  externalId,
  title,
  releaseYear: 2001,
  platformIds,
  coverUrl: null,
});
const GAMES = [
  game('1', 'Ico', [PS2_ID]),
  game('2', 'Zelda: Breath of the Wild', [SWITCH_ID]),
  game('3', 'Zelda: Tears of the Kingdom', [SWITCH_ID]),
];

function setup() {
  const clock = new FixedClock();
  const jobs = new InMemoryImportJobRepository();
  const target = new FakeImportTarget();
  const barcodes = new InMemoryBarcodeIndex();
  const finder = new FakeGameFinder(GAMES);
  const queue = new InlineImportQueue();
  const identify = new IdentifyImport(jobs, barcodes, finder, clock);
  const run = new RunImport(jobs, target, barcodes, clock);
  queue.bind({ identify: (id) => identify.execute(id), run: (id) => run.execute(id) });
  const start = new StartImport({
    target,
    format: new CsvImportFormat(),
    jobs,
    queue,
    ids: new SequentialIdGenerator('import'),
    clock,
  });
  const ref = { userId: TARGET_OWNER, collectionId: TARGET_COLLECTION };
  const upload = (csv: string) =>
    start.execute({ ...ref, fileName: 'juegos.csv', bytes: new TextEncoder().encode(csv) });
  return {
    clock,
    jobs,
    target,
    barcodes,
    finder,
    queue,
    ref,
    upload,
    get: new GetImport(jobs),
    select: new SelectImportRow(jobs, clock),
    confirm: new ConfirmImport(jobs, queue, clock),
    undo: new UndoImport(jobs, target, clock),
  };
}

const CSV = [
  'title;platform;barcode;Notas raras',
  'Ico;PS2;711719;x',
  'Zelda;Switch;;',
  'Juego inventado;PS2;;',
  ';Dreamcast;;',
].join('\n');

describe('importación de un CSV', () => {
  it('lee, identifica en segundo plano y deja las filas listas para revisar', async () => {
    const t = setup();
    const started = await t.upload(CSV);
    if (!started.ok) throw new Error('debería empezar');

    const job = await t.jobs.findById(started.value.id);
    expect(job?.status).toBe('review');
    expect(job?.toProps().ignoredColumns).toEqual(['Notas raras']);
    expect(job?.rows.map((r) => [r.line, r.match, r.unmatchedReason])).toEqual([
      [2, 'matched', null],
      [3, 'ambiguous', null],
      [4, 'unmatched', 'not_found'],
      [5, 'invalid', null],
    ]);
    expect(job?.rows[1]?.candidates.map((c) => c.externalId)).toEqual(['2', '3']);
    expect(job?.rows[3]?.issues).toEqual([
      { path: 'platform', code: 'unknown_platform' },
      { path: 'title', code: 'required' },
    ]);
    // «Juego inventado» no aparece en PS2 y se prueba también sin plataforma.
    expect(t.finder.calls).toContain(`Juego inventado|${PS2_ID}`);
    expect(t.finder.calls).toContain('Juego inventado|*');
  });

  it('rechaza ficheros sin columna de título, vacíos o de otra persona', async () => {
    const t = setup();
    const issue = async (csv: string) => {
      const result = await t.upload(csv);
      return result.ok
        ? null
        : result.error.kind === 'validation'
          ? result.error.issues
          : result.error.code;
    };
    expect(await issue('platform\nPS2')).toEqual([{ path: 'file', code: 'missing_title_column' }]);
    expect(await issue('title;platform\n;\n')).toEqual([{ path: 'file', code: 'empty_file' }]);
    expect(await issue('')).toEqual([{ path: 'file', code: 'empty_file' }]);
    const other = await new StartImport({
      target: t.target,
      format: new CsvImportFormat(),
      jobs: t.jobs,
      queue: t.queue,
      ids: new SequentialIdGenerator(),
      clock: t.clock,
    }).execute({ ...t.ref, userId: 'bob', fileName: null, bytes: new Uint8Array([1]) });
    expect(other).toMatchObject({ ok: false, error: { code: 'collection_not_found' } });
  });

  it('solo una importación identificándose a la vez por persona', async () => {
    const t = setup();
    t.queue.paused = true;
    expect((await t.upload('title\nIco')).ok).toBe(true);

    const second = await t.upload('title\nZelda');
    expect(second).toMatchObject({ ok: false, error: { code: 'import_in_progress' } });

    await t.queue.drain();
    expect((await t.upload('title\nZelda')).ok).toBe(true);
  });

  it('si los proveedores no responden, la fila queda para alta manual', async () => {
    const t = setup();
    t.finder.failing = true;
    const started = await t.upload('title\nIco');
    const job = started.ok ? await t.jobs.findById(started.value.id) : null;
    expect(job?.rows[0]).toMatchObject({
      match: 'unmatched',
      unmatchedReason: 'unavailable',
      selection: { kind: 'manual' },
    });
  });

  it('revisa, confirma una vez, crea los ítems y recuerda los códigos de barras', async () => {
    const t = setup();
    const started = await t.upload(CSV);
    if (!started.ok) throw new Error('debería empezar');
    const importRef = { ...t.ref, importId: started.value.id };

    const picked = await t.select.execute({
      ...importRef,
      line: 3,
      selection: { kind: 'candidate', provider: 'igdb', externalId: '3' },
    });
    expect(picked.ok && picked.value.selection).toEqual({
      kind: 'candidate',
      provider: 'igdb',
      externalId: '3',
    });
    t.target.rejectTitles.add('Juego inventado');
    const confirmed = await t.confirm.execute({ ...importRef, unresolved: 'manual' });
    expect(confirmed.ok).toBe(true);
    const again = await t.confirm.execute({ ...importRef, unresolved: 'skip' });
    expect(again.ok).toBe(true);
    expect(t.queue.enqueued.filter((name) => name.startsWith('run:'))).toHaveLength(1);

    const job = await t.get.execute(importRef);
    if (!job.ok) throw new Error('debería existir');
    expect(job.value.status).toBe('completed');
    expect(job.value.rows.map((r) => r.outcome)).toEqual([
      'imported',
      'imported',
      'failed',
      'skipped',
    ]);
    expect(job.value.rows[2]?.issues).toEqual([{ path: 'attributes.platform', code: 'required' }]);
    expect(t.target.added.map((a) => [a.values.title, a.metadata?.externalId])).toEqual([
      ['Ico', '1'],
      ['Zelda', '3'],
    ]);
    expect(await t.barcodes.find('711719')).toMatchObject({ externalId: '1', platformId: PS2_ID });

    // Un CSV posterior con el mismo código se identifica sin buscar.
    t.finder.calls.length = 0;
    const second = await t.upload('barcode\n711719');
    const secondJob = second.ok ? await t.jobs.findById(second.value.id) : null;
    expect(secondJob?.rows[0]).toMatchObject({ match: 'matched', values: { title: 'Ico' } });
    expect(t.finder.calls).toEqual([]);
  });

  it('una fila cuyo proveedor falla al crear el ítem queda como fallida', async () => {
    const t = setup();
    t.target.unavailableTitles.add('Ico');
    const started = await t.upload('title;platform\nIco;PS2');
    if (!started.ok) throw new Error('debería empezar');
    await t.confirm.execute({ ...t.ref, importId: started.value.id, unresolved: 'skip' });
    const job = await t.jobs.findById(started.value.id);
    expect(job?.rows[0]).toMatchObject({
      outcome: 'failed',
      issues: [{ path: 'item', code: 'external_service_unavailable' }],
    });
  });

  it('deshace la importación durante 24 horas', async () => {
    const t = setup();
    const started = await t.upload('title;platform\nIco;PS2');
    if (!started.ok) throw new Error('debería empezar');
    const importRef = { ...t.ref, importId: started.value.id };
    await t.confirm.execute({ ...importRef, unresolved: 'skip' });

    t.clock.advance(IMPORT_UNDO_MS - 1000);
    const undone = await t.undo.execute(importRef);
    expect(undone.ok && undone.value.status).toBe('undone');
    expect(t.target.removed).toEqual([t.target.added[0]?.itemId]);
    expect(await t.undo.execute(importRef)).toMatchObject({
      ok: false,
      error: { code: 'import_wrong_status' },
    });
  });

  it('la importación de otra persona o de otra colección no existe', async () => {
    const t = setup();
    const started = await t.upload('title\nIco');
    if (!started.ok) throw new Error('debería empezar');
    for (const ref of [
      { ...t.ref, userId: 'bob', importId: started.value.id },
      { ...t.ref, collectionId: 'otra', importId: started.value.id },
    ]) {
      expect(await t.get.execute(ref)).toMatchObject({
        ok: false,
        error: { code: 'import_not_found' },
      });
    }
  });

  it('la plantilla trae las columnas de la colección', async () => {
    const t = setup();
    const template = await new GetImportTemplate(t.target).execute(t.ref);
    expect(template.ok && template.value).toEqual(
      expect.arrayContaining(['title', 'barcode', 'platform', 'region', 'cf.Tasación', 'cf.Balda']),
    );
  });

  it('puntúa por título y penaliza otra plataforma', () => {
    const scored = scoreCandidates(GAMES, 'Ico', SWITCH_ID);
    expect(scored[0]).toMatchObject({ externalId: '1', score: 0.7 });
  });

  it('los trabajos que no están en su paso no hacen nada', async () => {
    const t = setup();
    const identify = new IdentifyImport(t.jobs, t.barcodes, t.finder, t.clock);
    const run = new RunImport(t.jobs, t.target, t.barcodes, t.clock);
    await identify.execute('no-existe');
    await run.execute('no-existe');
    const started = await t.upload('title\nIco');
    if (!started.ok) throw new Error('debería empezar');
    // Ya está en revisión: ni se vuelve a identificar ni se importa sin confirmar.
    await identify.execute(started.value.id);
    await run.execute(started.value.id);
    expect((await t.jobs.findById(started.value.id))?.status).toBe('review');
    expect(t.target.added).toEqual([]);
  });

  it('guarda el progreso por tandas y usa la plataforma del candidato si la fila no la trae', async () => {
    const t = setup();
    const rows = Array.from({ length: 12 }, () => 'Ico');
    const started = await t.upload(['title', ...rows].join('\n'));
    if (!started.ok) throw new Error('debería empezar');
    const savesAfterIdentify = t.jobs.saves;
    expect(savesAfterIdentify).toBeGreaterThanOrEqual(2);

    await t.confirm.execute({ ...t.ref, importId: started.value.id, unresolved: 'skip' });
    expect(t.jobs.saves - savesAfterIdentify).toBeGreaterThanOrEqual(3);
    expect(t.target.added).toHaveLength(12);
    expect(t.target.added[0]?.values).toMatchObject({
      platformId: PS2_ID,
      attributes: { platform: PS2_ID },
    });
  });

  it('rechaza ficheros con demasiadas filas o que no son texto', async () => {
    const t = setup();
    const big = await t.upload(
      ['title', ...Array.from({ length: 5001 }, (_, i) => `J${i}`)].join('\n'),
    );
    expect(big).toMatchObject({
      ok: false,
      error: { issues: [{ path: 'file', code: 'too_many_rows' }] },
    });
    const binary = await new StartImport({
      target: t.target,
      format: new CsvImportFormat(),
      jobs: t.jobs,
      queue: t.queue,
      ids: new SequentialIdGenerator(),
      clock: t.clock,
    }).execute({ ...t.ref, fileName: null, bytes: new Uint8Array([0xff, 0xfe, 0xfd]) });
    expect(binary.ok).toBe(false);
  });

  it('el esquema sale del tipo y de los campos propios de la colección', () => {
    const videogames = createTypeRegistry().find('videogames');
    if (!videogames) throw new Error('debería existir');
    const collection = {
      currency: 'EUR',
      customFields: [
        {
          key: 'cf_a',
          label: 'Balda',
          dataType: 'select',
          options: [{ value: 'o1', label: 'Arriba' }],
        },
        { key: 'cf_b', label: 'Notas', dataType: 'text' },
      ],
    } as unknown as Collection;
    const schema = schemaOf(videogames, collection, []);
    expect(schema.defaultKind).toBe('game');
    expect(schema.defaults).toEqual({ game: { format: 'physical' } });
    expect(schema.attributes.find((a) => a.key === 'platform')?.kinds.length).toBeGreaterThan(1);
    expect(schema.customFields).toEqual([
      {
        key: 'cf_a',
        label: 'Balda',
        dataType: 'select',
        options: [{ value: 'o1', label: 'Arriba' }],
      },
      { key: 'cf_b', label: 'Notas', dataType: 'text' },
    ]);

    const empty = { id: 'otro', version: 1, labelKey: 'x', kinds: [] } as CollectionTypeDefinition;
    expect(schemaOf(empty, collection, [])).toMatchObject({
      kinds: [],
      defaultKind: '',
      defaults: {},
    });
  });
});
