import type {
  ExternalServiceUnavailableError,
  NotFoundError,
  ValidationError,
} from '../../../../shared-kernel/domain/domain-error.js';
import type { Result } from '../../../../shared-kernel/domain/result.js';
import type { ImportSchema } from '../../domain/import-schema.js';
import type { RowValues } from '../../domain/import-row.js';

export interface ImportItemCommand {
  readonly userId: string;
  readonly collectionId: string;
  readonly values: RowValues;
  readonly metadata?: { readonly provider: string; readonly externalId: string };
}

/**
 * Colección de destino, a través de los casos de uso públicos de collections, type-system y
 * catalog: su esquema de columnas, el alta de un ítem y su borrado (para deshacer).
 */
export interface ImportTarget {
  schemaFor(collectionId: string, userId: string): Promise<Result<ImportSchema, NotFoundError>>;
  addItem(
    command: ImportItemCommand,
  ): Promise<Result<string, NotFoundError | ValidationError | ExternalServiceUnavailableError>>;
  removeItem(command: { userId: string; collectionId: string; itemId: string }): Promise<void>;
}

export const IMPORT_TARGET = Symbol('ImportTarget');
