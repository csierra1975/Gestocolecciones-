import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import {
  matchOf,
  type ImportCandidate,
  type ImportRowState,
  type ImportSelection,
  type RowIssue,
  type UnmatchedReason,
} from './import-row.js';

export type ImportStatus = 'identifying' | 'review' | 'importing' | 'completed' | 'undone';

export const IMPORT_UNDO_MS = 24 * 60 * 60 * 1000;

export interface ImportJobProps {
  readonly id: string;
  readonly collectionId: string;
  readonly ownerId: string;
  readonly status: ImportStatus;
  readonly fileName: string | null;
  readonly ignoredColumns: readonly string[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly completedAt: Date | null;
  readonly rows: readonly ImportRowState[];
}

export const importNotFound = (): NotFoundError => new NotFoundError('import_not_found');
const rowNotFound = (): NotFoundError => new NotFoundError('import_row_not_found');
const wrongStatus = (): ConflictError => new ConflictError('import_wrong_status');

/** Resultado de identificar una fila (lo calcula la cadena de identificación). */
export interface RowIdentification {
  readonly candidates: readonly ImportCandidate[];
  readonly unmatchedReason?: UnmatchedReason;
  /** Título o plataforma deducidos (p. ej. del índice de códigos de barras). */
  readonly title?: string;
  readonly platformId?: string;
}

/**
 * Importación de un CSV en una colección (agregado): sus filas pasan por identificación,
 * revisión e importación. Guarda qué filas han cambiado para que el repositorio escriba solo
 * esas.
 */
export class ImportJob {
  private readonly rowsByLine: Map<number, ImportRowState>;
  private readonly changedLines = new Set<number>();

  private constructor(private props: ImportJobProps) {
    this.rowsByLine = new Map(props.rows.map((row) => [row.line, row]));
  }

  static start(input: {
    id: string;
    collectionId: string;
    ownerId: string;
    fileName: string | null;
    ignoredColumns: readonly string[];
    rows: readonly ImportRowState[];
    now: Date;
  }): ImportJob {
    const { now, ...fields } = input;
    const job = new ImportJob({
      ...fields,
      status: 'identifying',
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    });
    for (const row of input.rows) job.changedLines.add(row.line);
    return job;
  }

  static restore(props: ImportJobProps): ImportJob {
    return new ImportJob(props);
  }

  get id(): string {
    return this.props.id;
  }
  get collectionId(): string {
    return this.props.collectionId;
  }
  get ownerId(): string {
    return this.props.ownerId;
  }
  get status(): ImportStatus {
    return this.props.status;
  }
  get completedAt(): Date | null {
    return this.props.completedAt;
  }
  get rows(): readonly ImportRowState[] {
    return [...this.rowsByLine.values()];
  }
  /** Hasta cuándo se puede deshacer (solo si está completada). */
  get undoableUntil(): Date | null {
    return this.props.status === 'completed' && this.props.completedAt
      ? new Date(this.props.completedAt.getTime() + IMPORT_UNDO_MS)
      : null;
  }

  toProps(): ImportJobProps {
    return { ...this.props, rows: this.rows };
  }

  /** Filas cambiadas desde la última vez; el repositorio las escribe y vacía la lista. */
  pullChangedRows(): ImportRowState[] {
    const rows = [...this.changedLines].flatMap((line) => {
      const row = this.rowsByLine.get(line);
      return row ? [row] : [];
    });
    this.changedLines.clear();
    return rows;
  }

  /** Filas que aún esperan a la cadena de identificación. */
  pendingRows(): ImportRowState[] {
    return this.rows.filter((row) => row.match === 'pending');
  }

  identify(line: number, result: RowIdentification, now: Date): void {
    const row = this.rowsByLine.get(line);
    if (!row || row.match !== 'pending' || this.props.status !== 'identifying') return;
    const candidates = [...result.candidates].sort((a, b) => b.score - a.score);
    const match = result.unmatchedReason ? 'unmatched' : matchOf(candidates);
    const best = candidates[0];
    let selection: ImportSelection | null = null;
    if (match === 'matched' && best) {
      selection = { kind: 'candidate', provider: best.provider, externalId: best.externalId };
    } else if (match === 'unmatched') {
      selection = row.values.title || result.title ? { kind: 'manual' } : { kind: 'skip' };
    }
    const values = {
      ...row.values,
      ...(result.title && !row.values.title ? { title: result.title } : {}),
      ...(result.platformId && !row.values.platformId ? { platformId: result.platformId } : {}),
    };
    this.replaceRow({
      ...row,
      values,
      candidates,
      match,
      unmatchedReason: match === 'unmatched' ? (result.unmatchedReason ?? 'not_found') : null,
      selection,
      issues:
        match === 'unmatched' && !values.title
          ? [...row.issues, { path: 'barcode', code: 'barcode_not_found' }]
          : row.issues,
    });
    this.touch(now);
  }

  /** Termina la identificación: la persona ya puede revisar. */
  finishIdentification(now: Date): void {
    if (this.props.status !== 'identifying') return;
    this.props = { ...this.props, status: 'review' };
    this.touch(now);
  }

  select(
    line: number,
    selection: ImportSelection,
    now: Date,
  ): Result<void, NotFoundError | ConflictError | ValidationError> {
    if (this.props.status !== 'review') return err(wrongStatus());
    const row = this.rowsByLine.get(line);
    if (!row) return err(rowNotFound());
    if (row.match === 'invalid') return err(new ConflictError('import_row_invalid'));
    if (selection.kind === 'manual' && !row.values.title) {
      return err(new ValidationError([{ path: 'selection', code: 'title_required' }]));
    }
    if (
      selection.kind === 'candidate' &&
      !row.candidates.some(
        (c) => c.provider === selection.provider && c.externalId === selection.externalId,
      )
    ) {
      return err(new ValidationError([{ path: 'selection', code: 'unknown_candidate' }]));
    }
    this.replaceRow({ ...row, selection });
    this.touch(now);
    return ok(undefined);
  }

  /**
   * Confirma la revisión: las filas sin decidir se importan como alta manual o se omiten.
   * Devuelve `false` si ya estaba confirmada (la confirmación es idempotente).
   */
  confirm(unresolved: 'manual' | 'skip', now: Date): Result<boolean, ConflictError> {
    if (this.props.status === 'importing' || this.props.status === 'completed') return ok(false);
    if (this.props.status !== 'review') return err(wrongStatus());
    for (const row of this.rows) {
      if (row.selection) continue;
      const choice = unresolved === 'manual' && row.values.title ? 'manual' : 'skip';
      this.replaceRow({ ...row, selection: { kind: choice } });
    }
    this.props = { ...this.props, status: 'importing' };
    this.touch(now);
    return ok(true);
  }

  /** Filas que quedan por importar (sin resultado todavía). */
  rowsToImport(): ImportRowState[] {
    return this.props.status === 'importing' ? this.rows.filter((row) => row.outcome === null) : [];
  }

  recordImported(line: number, itemId: string, now: Date): void {
    this.recordOutcome(line, { outcome: 'imported', itemId }, now);
  }

  recordFailed(line: number, issues: readonly RowIssue[], now: Date): void {
    this.recordOutcome(line, { outcome: 'failed', issues }, now);
  }

  recordSkipped(line: number, now: Date): void {
    this.recordOutcome(line, { outcome: 'skipped' }, now);
  }

  complete(now: Date): void {
    if (this.props.status !== 'importing') return;
    this.props = { ...this.props, status: 'completed', completedAt: now };
    this.touch(now);
  }

  /** Deshace la importación: devuelve los ítems que hay que borrar. */
  undo(now: Date): Result<string[], ConflictError> {
    const until = this.undoableUntil;
    if (!until) return err(wrongStatus());
    if (now.getTime() > until.getTime()) return err(new ConflictError('import_undo_expired'));
    const itemIds = this.rows.flatMap((row) => (row.itemId ? [row.itemId] : []));
    this.props = { ...this.props, status: 'undone' };
    this.touch(now);
    return ok(itemIds);
  }

  private recordOutcome(
    line: number,
    change: Pick<ImportRowState, 'outcome'> & Partial<Pick<ImportRowState, 'itemId' | 'issues'>>,
    now: Date,
  ): void {
    const row = this.rowsByLine.get(line);
    if (!row || row.outcome !== null) return;
    this.replaceRow({ ...row, ...change });
    this.touch(now);
  }

  private replaceRow(row: ImportRowState): void {
    this.rowsByLine.set(row.line, row);
    this.changedLines.add(row.line);
  }

  private touch(now: Date): void {
    this.props = { ...this.props, updatedAt: now };
  }
}
