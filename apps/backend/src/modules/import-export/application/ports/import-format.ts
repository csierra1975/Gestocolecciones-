import type { ValidationError } from '../../../../shared-kernel/domain/domain-error.js';
import type { Result } from '../../../../shared-kernel/domain/result.js';

/** Contenido de un fichero tabular: cabecera y filas de texto. */
export interface ParsedTable {
  readonly header: readonly string[];
  readonly records: readonly (readonly string[])[];
}

/**
 * Formato de fichero de importación (Strategy): CSV hoy; Excel u otra aplicación mañana.
 * Lee como mucho `maxRecords` filas de datos.
 */
export interface ImportFormat {
  parse(bytes: Uint8Array, maxRecords: number): Result<ParsedTable, ValidationError>;
}

export const IMPORT_FORMAT = Symbol('ImportFormat');
