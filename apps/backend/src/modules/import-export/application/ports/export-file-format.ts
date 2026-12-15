import type { ExportFormatName } from '../../domain/export-job.js';
import type { ExportItem } from '../../domain/row-writer.js';
import type { ExportedCollection } from './export-source.js';

export interface ExportDocument {
  readonly collection: ExportedCollection;
  readonly items: readonly ExportItem[];
  readonly exportedAt: Date;
}

/** Formato del fichero exportado (estrategia): CSV, JSON... */
export interface ExportFileFormat {
  readonly name: ExportFormatName;
  readonly extension: string;
  readonly contentType: string;
  write(document: ExportDocument): Uint8Array;
}

/** Formatos disponibles, por nombre. */
export type ExportFileFormats = ReadonlyMap<ExportFormatName, ExportFileFormat>;

export const EXPORT_FILE_FORMATS = Symbol('ExportFileFormats');
