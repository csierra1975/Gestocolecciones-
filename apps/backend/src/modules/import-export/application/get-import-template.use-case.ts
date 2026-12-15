import type { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { ok, type Result } from '../../../shared-kernel/domain/result.js';
import { columnsOf } from '../domain/import-schema.js';
import type { ImportTarget } from './ports/import-target.js';

/** Columnas de la plantilla CSV de una colección (base, del tipo y propias). */
export class GetImportTemplate {
  constructor(private readonly target: ImportTarget) {}

  async execute(query: {
    userId: string;
    collectionId: string;
  }): Promise<Result<string[], NotFoundError>> {
    const schema = await this.target.schemaFor(query.collectionId, query.userId);
    return schema.ok ? ok(columnsOf(schema.value)) : schema;
  }
}
