import type {
  ImportJob as ImportJobDto,
  ImportRow as ImportRowDto,
} from '@gestocolecciones/contracts';
import type { ImportJob } from '../domain/import-job.js';
import type { ImportRowState } from '../domain/import-row.js';

export function toImportRowDto(row: ImportRowState): ImportRowDto {
  return {
    line: row.line,
    title: row.values.title,
    barcode: row.values.barcode,
    platformText: row.values.platformText,
    platformId: row.values.platformId,
    kind: row.values.kind,
    purchasePrice: row.values.purchasePrice ?? null,
    match: row.match,
    unmatchedReason: row.unmatchedReason,
    candidates: row.candidates.map((c) => ({ ...c, platformIds: [...c.platformIds] })),
    selection: row.selection,
    issues: row.issues.map(({ path, code }) => ({ path, code })),
    outcome: row.outcome,
    itemId: row.itemId,
  };
}

export function toImportJobDto(job: ImportJob): ImportJobDto {
  const props = job.toProps();
  const rows = job.rows;
  return {
    id: props.id,
    collectionId: props.collectionId,
    status: props.status,
    fileName: props.fileName,
    totalRows: rows.length,
    identifiedRows: rows.filter((row) => row.match !== 'pending').length,
    processedRows: rows.filter((row) => row.outcome !== null).length,
    importedRows: rows.filter((row) => row.outcome === 'imported').length,
    failedRows: rows.filter((row) => row.outcome === 'failed').length,
    ignoredColumns: [...props.ignoredColumns],
    createdAt: props.createdAt.toISOString(),
    completedAt: props.completedAt?.toISOString() ?? null,
    undoableUntil: job.undoableUntil?.toISOString() ?? null,
    rows: rows.map(toImportRowDto),
  };
}
