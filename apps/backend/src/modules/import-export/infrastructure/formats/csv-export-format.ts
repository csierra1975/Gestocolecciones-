import { stringify } from 'csv-stringify/sync';
import type {
  ExportDocument,
  ExportFileFormat,
} from '../../application/ports/export-file-format.js';
import { RowWriter } from '../../domain/row-writer.js';
import { escapeFormula } from './csv-formula.js';

const UTF8_BOM = '﻿';

/**
 * CSV con las mismas columnas que la plantilla de importación (ADR 033), en UTF-8 con BOM para
 * que Excel lo abra bien. Se puede volver a importar tal cual. Las celdas que una hoja de cálculo
 * ejecutaría como fórmula salen con un apóstrofo delante (ver `escapeFormula`).
 */
export class CsvExportFormat implements ExportFileFormat {
  readonly name = 'csv';
  readonly extension = 'csv';
  readonly contentType = 'text/csv; charset=utf-8';

  write(document: ExportDocument): Uint8Array {
    const writer = new RowWriter(document.collection.schema);
    const rows = [writer.header, ...document.items.map((item) => writer.write(item))];
    const safeRows = rows.map((row) => row.map(escapeFormula));
    return new TextEncoder().encode(`${UTF8_BOM}${stringify(safeRows)}`);
  }
}
