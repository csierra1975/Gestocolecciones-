import type { NotFoundError } from '../../../../shared-kernel/domain/domain-error.js';
import type { Result } from '../../../../shared-kernel/domain/result.js';
import type { ImportSchema } from '../../domain/import-schema.js';
import type { ExportItem } from '../../domain/row-writer.js';

export interface ExportedCollection {
  readonly name: string;
  readonly typeId: string;
  readonly schema: ImportSchema;
}

/**
 * Colección que se exporta, a través de los casos de uso públicos de collections, type-system
 * y catalog: su esquema de columnas y sus ítems, por páginas.
 */
export interface ExportSource {
  collection(
    collectionId: string,
    userId: string,
  ): Promise<Result<ExportedCollection, NotFoundError>>;
  items(collectionId: string, userId: string): AsyncIterable<ExportItem>;
}

export const EXPORT_SOURCE = Symbol('ExportSource');
