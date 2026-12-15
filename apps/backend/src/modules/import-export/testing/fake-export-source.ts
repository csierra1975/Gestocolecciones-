import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { ExportedCollection, ExportSource } from '../application/ports/export-source.js';
import type { ExportItem } from '../domain/row-writer.js';
import { TARGET_COLLECTION, TARGET_OWNER, videogamesSchema } from './fake-import-target.js';

/** Ítem de ejemplo para exportar, con valores por defecto razonables. */
export const anExportItem = (overrides: Partial<ExportItem> = {}): ExportItem => ({
  kind: 'game',
  title: 'Ico',
  platformId: null,
  status: 'owned',
  quantity: 1,
  conditionGrade: null,
  acquiredAt: null,
  purchasePrice: null,
  purchasePlace: null,
  description: null,
  tags: [],
  attributes: {},
  customValues: {},
  ...overrides,
});

/** Colección TARGET_COLLECTION de TARGET_OWNER en memoria, con los ítems que se le den. */
export class FakeExportSource implements ExportSource {
  readonly stored: ExportItem[] = [];
  name = 'Mis juegos';

  collection(
    collectionId: string,
    userId: string,
  ): Promise<Result<ExportedCollection, NotFoundError>> {
    return Promise.resolve(
      collectionId === TARGET_COLLECTION && userId === TARGET_OWNER
        ? ok({ name: this.name, typeId: 'videogames', schema: videogamesSchema() })
        : err(new NotFoundError('collection_not_found')),
    );
  }

  async *items(): AsyncIterable<ExportItem> {
    await Promise.resolve();
    yield* this.stored;
  }
}
