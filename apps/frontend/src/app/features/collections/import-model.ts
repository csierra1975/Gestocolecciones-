import { errorKey } from './feedback';
import type { ImportJob, ImportRow } from '../../data-access/imports/imports-api.service';

export type RowFilter = 'all' | 'matched' | 'ambiguous' | 'unmatched' | 'invalid';
export const ROW_FILTERS: readonly RowFilter[] = [
  'all',
  'ambiguous',
  'unmatched',
  'matched',
  'invalid',
];

/** Filas por grupo de la revisión. */
export function rowCounts(job: ImportJob): Readonly<Record<RowFilter, number>> {
  const counts: Record<RowFilter, number> = {
    all: job.rows.length,
    matched: 0,
    ambiguous: 0,
    unmatched: 0,
    invalid: 0,
  };
  for (const row of job.rows) {
    if (row.match !== 'pending') counts[row.match]++;
  }
  return counts;
}

export const rowsFor = (job: ImportJob, filter: RowFilter): ImportRow[] =>
  filter === 'all' ? job.rows : job.rows.filter((row) => row.match === filter);

/** Filas que la persona no ha decidido todavía. */
export const undecided = (job: ImportJob): number =>
  job.rows.filter((row) => row.selection === null).length;

/** Filas que se importarán si confirma ahora, según qué haga con las que no decidió. */
export function rowsToImport(job: ImportJob, unresolved: 'manual' | 'skip'): number {
  return job.rows.filter((row) => {
    if (row.selection) return row.selection.kind !== 'skip';
    return unresolved === 'manual' && row.title !== null;
  }).length;
}

/** Valor del grupo de opciones de una fila: el candidato, alta manual u omitir. */
export function selectionValue(row: ImportRow): string | null {
  const selection = row.selection;
  if (!selection) return null;
  return selection.kind === 'candidate'
    ? `${selection.provider}:${selection.externalId}`
    : selection.kind;
}

const ISSUE_CODES = new Set([
  'required',
  'invalid_value',
  'unknown_platform',
  'barcode_not_found',
  'external_service_unavailable',
  'not_found',
]);

/** Clave de traducción de un problema de una fila. */
export const issueKey = (code: string): string =>
  `import.issues.${ISSUE_CODES.has(code) ? code : 'other'}`;

/** Columna o campo de un problema, tal como lo entiende la persona (sin prefijos internos). */
export const issueField = (path: string): string =>
  path.replace(/^attributes\./u, '').replace(/^customValues\./u, 'cf.');

/** Códigos de error del fichero con traducción en `import.fileErrors.*`. */
const FILE_ERRORS = new Set([
  'empty_file',
  'too_many_rows',
  'missing_title_column',
  'invalid_encoding',
  'malformed_csv',
  'too_large',
  'not_csv',
]);

/** Clave del error de subida: el del fichero (en `errors[0]`) o el general de la API. */
export function fileErrorKey(code: string, fileIssue?: string): string {
  const specific = code === 'payload_too_large' ? 'too_large' : (fileIssue ?? code);
  return FILE_ERRORS.has(specific) ? `import.fileErrors.${specific}` : errorKey(code);
}
