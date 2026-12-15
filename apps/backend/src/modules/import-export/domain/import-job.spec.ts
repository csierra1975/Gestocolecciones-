import { ImportJob, IMPORT_UNDO_MS } from './import-job.js';
import { newRow, type RowValues } from './import-row.js';

const NOW = new Date('2026-03-01T10:00:00Z');
const values = (title: string | null): RowValues => ({
  title,
  barcode: null,
  platformText: null,
  platformId: null,
  kind: 'game',
  attributes: {},
  customValues: {},
});
const candidate = (externalId: string, score: number) => ({
  provider: 'igdb',
  externalId,
  title: `Juego ${externalId}`,
  releaseYear: null,
  platformIds: [],
  coverUrl: null,
  score,
});

function aJob() {
  return ImportJob.start({
    id: 'job',
    collectionId: 'c',
    ownerId: 'o',
    fileName: null,
    ignoredColumns: [],
    rows: [
      newRow(2, values('Ico'), []),
      newRow(3, values('Zelda'), []),
      newRow(4, values(null), [{ path: 'title', code: 'required' }]),
    ],
    now: NOW,
  });
}

describe('ImportJob', () => {
  it('clasifica cada fila según sus candidatos y propone una decisión', () => {
    const job = aJob();
    job.identify(2, { candidates: [candidate('1', 0.95), candidate('2', 0.5)] }, NOW);
    job.identify(3, { candidates: [candidate('3', 0.95), candidate('4', 0.9)] }, NOW);
    job.finishIdentification(NOW);

    const [ico, zelda, invalid] = job.rows;
    expect(ico?.match).toBe('matched');
    expect(ico?.selection).toEqual({ kind: 'candidate', provider: 'igdb', externalId: '1' });
    expect(zelda?.match).toBe('ambiguous');
    expect(zelda?.selection).toBeNull();
    expect(invalid?.match).toBe('invalid');
    expect(invalid?.selection).toEqual({ kind: 'skip' });
    expect(job.status).toBe('review');
  });

  it('solo deja elegir candidatos de la fila y no toca las filas con errores', () => {
    const job = aJob();
    job.identify(2, { candidates: [candidate('1', 0.6)] }, NOW);
    job.identify(3, { candidates: [], unmatchedReason: 'not_found' }, NOW);
    job.finishIdentification(NOW);

    const pick = (line: number, externalId: string) =>
      job.select(line, { kind: 'candidate', provider: 'igdb', externalId }, NOW);
    expect(pick(2, '1').ok).toBe(true);
    expect(pick(2, '9')).toMatchObject({ ok: false, error: { kind: 'validation' } });
    expect(job.select(4, { kind: 'manual' }, NOW)).toMatchObject({
      ok: false,
      error: { code: 'import_row_invalid' },
    });
    expect(job.select(99, { kind: 'skip' }, NOW)).toMatchObject({
      ok: false,
      error: { code: 'import_row_not_found' },
    });
  });

  it('confirma una sola vez y se puede deshacer durante 24 horas', () => {
    const job = aJob();
    job.identify(2, { candidates: [candidate('1', 0.95)] }, NOW);
    job.identify(3, { candidates: [candidate('3', 0.5)] }, NOW);
    job.finishIdentification(NOW);

    expect(job.confirm('manual', NOW)).toEqual({ ok: true, value: true });
    expect(job.confirm('manual', NOW)).toEqual({ ok: true, value: false });
    expect(job.rows[1]?.selection).toEqual({ kind: 'manual' });
    expect(job.rowsToImport().map((r) => r.line)).toEqual([2, 3, 4]);

    job.recordImported(2, 'item-1', NOW);
    job.recordImported(3, 'item-2', NOW);
    job.recordSkipped(4, NOW);
    job.recordFailed(2, [{ path: 'x', code: 'y' }], NOW);
    expect(job.rows[0]?.outcome).toBe('imported');
    job.complete(NOW);

    const late = new Date(NOW.getTime() + IMPORT_UNDO_MS + 1);
    expect(job.undo(late)).toMatchObject({ ok: false, error: { code: 'import_undo_expired' } });
    expect(job.undo(NOW)).toEqual({ ok: true, value: ['item-1', 'item-2'] });
    expect(job.status).toBe('undone');
    expect(job.undoableUntil).toBeNull();
  });

  it('una fila sin título que no se identifica por su código no puede importarse', () => {
    const job = ImportJob.start({
      id: 'job',
      collectionId: 'c',
      ownerId: 'o',
      fileName: null,
      ignoredColumns: [],
      rows: [newRow(2, { ...values(null), barcode: '123' }, [])],
      now: NOW,
    });
    job.identify(2, { candidates: [], unmatchedReason: 'not_found' }, NOW);
    expect(job.rows[0]).toMatchObject({
      match: 'unmatched',
      selection: { kind: 'skip' },
      issues: [{ path: 'barcode', code: 'barcode_not_found' }],
    });
  });
});
