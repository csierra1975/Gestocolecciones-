import type { ImportJob, ImportRow } from '../../data-access/imports/imports-api.service';
import { fileErrorKey, issueField, rowCounts, rowsToImport, undecided } from './import-model';
import { importFileProblem } from './import.store';

const row = (overrides: Partial<ImportRow>): ImportRow => ({
  line: 2,
  title: 'Ico',
  barcode: null,
  platformText: null,
  platformId: null,
  kind: 'game',
  purchasePrice: null,
  match: 'matched',
  unmatchedReason: null,
  candidates: [],
  selection: null,
  issues: [],
  outcome: null,
  itemId: null,
  ...overrides,
});

const job = {
  rows: [
    row({ selection: { kind: 'manual' } }),
    row({ match: 'ambiguous' }),
    row({ match: 'unmatched', title: null }),
    row({ match: 'invalid', selection: { kind: 'skip' } }),
  ],
} as ImportJob;

describe('modelo de la importación', () => {
  it('cuenta filas por grupo y las que se importarán', () => {
    expect(rowCounts(job)).toEqual({ all: 4, matched: 1, ambiguous: 1, unmatched: 1, invalid: 1 });
    expect(undecided(job)).toBe(2);
    expect(rowsToImport(job, 'manual')).toBe(2);
    expect(rowsToImport(job, 'skip')).toBe(1);
  });

  it('traduce problemas y errores del fichero', () => {
    expect(issueField('attributes.region')).toBe('region');
    expect(issueField('customValues.cf_x')).toBe('cf.cf_x');
    expect(fileErrorKey('payload_too_large')).toBe('import.fileErrors.too_large');
    expect(fileErrorKey('validation_failed', 'empty_file')).toBe('import.fileErrors.empty_file');
    expect(fileErrorKey('network_error')).toBe('errors.network_error');
    expect(fileErrorKey('import_in_progress')).toBe('errors.import_in_progress');
  });

  it('acepta CSV aunque el sistema les dé otro tipo, y no ficheros grandes', () => {
    expect(
      importFileProblem(new File(['a'], 'a.csv', { type: 'application/vnd.ms-excel' })),
    ).toBeNull();
    expect(importFileProblem(new File(['a'], 'a.png', { type: 'image/png' }))).toBe('not_csv');
    const big = new File(['a'], 'a.csv');
    Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 });
    expect(importFileProblem(big)).toBe('too_large');
  });
});
