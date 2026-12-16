import { parse } from 'csv-parse/sync';
import { ValidationError } from '../../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../../shared-kernel/domain/result.js';
import type { ImportFormat, ParsedTable } from '../../application/ports/import-format.js';
import { unescapeFormula } from './csv-formula.js';

const DELIMITERS = [',', ';', '\t'] as const;

const fileIssue = (code: string) => new ValidationError([{ path: 'file', code }]);

/**
 * CSV en UTF-8 (con o sin BOM) con cabecera. El separador se detecta en la primera línea:
 * coma, punto y coma (lo habitual en Excel en español) o tabulador.
 */
export class CsvImportFormat implements ImportFormat {
  parse(bytes: Uint8Array, maxRecords: number): Result<ParsedTable, ValidationError> {
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return err(fileIssue('invalid_encoding'));
    }
    let rows: string[][];
    try {
      rows = parse(text, {
        bom: true,
        delimiter: detectDelimiter(text),
        relax_column_count: true,
        skip_empty_lines: true,
        trim: true,
        // La cabecera más las filas de datos pedidas.
        to: maxRecords + 1,
        // Deshace la protección contra fórmulas de nuestra exportación.
        cast: (value) => unescapeFormula(value),
      });
    } catch {
      return err(fileIssue('malformed_csv'));
    }
    const [header, ...records] = rows;
    if (!header || header.every((cell) => cell.length === 0)) return err(fileIssue('empty_file'));
    return ok({ header, records });
  }
}

/** Separador más frecuente en la primera línea (fuera de comillas). */
export function detectDelimiter(text: string): string {
  const counts = new Map<string, number>(DELIMITERS.map((d) => [d, 0]));
  let quoted = false;
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && (char === '\n' || char === '\r')) break;
    else if (!quoted && counts.has(char)) counts.set(char, (counts.get(char) ?? 0) + 1);
  }
  let best: string = DELIMITERS[0];
  for (const [delimiter, count] of counts) {
    if (count > (counts.get(best) ?? 0)) best = delimiter;
  }
  return best;
}
