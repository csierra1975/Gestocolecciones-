import { stringify } from 'csv-stringify/sync';
import type {
  ExportDocument,
  ExportFileFormat,
} from '../../application/ports/export-file-format.js';
import { RowWriter } from '../../domain/row-writer.js';

const UTF8_BOM = '﻿';

/**
 * CSV con las mismas columnas que la plantilla de importación (ADR 033), en UTF-8 con BOM para
 * que Excel lo abra bien. Se puede volver a importar tal cual.
 */
export class CsvExportFormat implements ExportFileFormat {
  readonly name = 'csv';
  readonly extension = 'csv';
  readonly contentType = 'text/csv; charset=utf-8';

  write(document: ExportDocument): Uint8Array {
    const writer = new RowWriter(document.collection.schema);
    const rows = [writer.header, ...document.items.map((item) => writer.write(item))];
    return new TextEncoder().encode(`${UTF8_BOM}${stringify(rows)}`);
  }
}
