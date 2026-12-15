import type { ConditionGrade } from '@gestocolecciones/contracts';
import type {
  ExternalServiceUnavailableError,
  NotFoundError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { ListPlatforms } from '../../catalog/index.js';
import type { AddItem, DeleteItem, GetCollection } from '../../collections/index.js';
import type { GetCollectionType } from '../../type-system/index.js';
import type { ImportItemCommand, ImportTarget } from '../application/ports/import-target.js';
import { schemaOf } from '../application/import-schema-builder.js';
import type { ImportSchema } from '../domain/import-schema.js';

/** Colección de destino sobre los casos de uso públicos de collections, type-system y catalog. */
export class CollectionsImportTarget implements ImportTarget {
  constructor(
    private readonly deps: {
      readonly getCollection: GetCollection;
      readonly getType: GetCollectionType;
      readonly listPlatforms: ListPlatforms;
      readonly addItem: AddItem;
      readonly deleteItem: DeleteItem;
    },
  ) {}

  async schemaFor(
    collectionId: string,
    userId: string,
  ): Promise<Result<ImportSchema, NotFoundError>> {
    const collection = await this.deps.getCollection.execute({ userId, collectionId });
    if (!collection.ok) return collection;
    const type = this.deps.getType.execute({ typeId: collection.value.typeId });
    if (!type.ok) return type;
    const platforms = await this.deps.listPlatforms.execute();
    return ok(schemaOf(type.value, collection.value, platforms));
  }

  async addItem(
    command: ImportItemCommand,
  ): Promise<Result<string, NotFoundError | ValidationError | ExternalServiceUnavailableError>> {
    const { values } = command;
    const added = await this.deps.addItem.execute({
      userId: command.userId,
      collectionId: command.collectionId,
      kind: values.kind,
      details: {
        title: values.title ?? '',
        attributes: values.attributes,
        customValues: values.customValues,
        ...(values.status !== undefined ? { status: values.status } : {}),
        ...(values.quantity !== undefined ? { quantity: values.quantity } : {}),
        ...(values.conditionGrade !== undefined
          ? { condition: { grade: values.conditionGrade as ConditionGrade } }
          : {}),
        ...(values.acquiredAt !== undefined ? { acquiredAt: values.acquiredAt } : {}),
        ...(values.purchasePrice !== undefined ? { purchasePrice: values.purchasePrice } : {}),
        ...(values.purchasePlace !== undefined ? { purchasePlace: values.purchasePlace } : {}),
        ...(values.description !== undefined ? { description: values.description } : {}),
        ...(values.tags !== undefined ? { tags: values.tags } : {}),
      },
      ...(command.metadata ? { metadata: command.metadata } : {}),
    });
    return added.ok ? ok(added.value.id) : added;
  }

  async removeItem(command: { userId: string; collectionId: string; itemId: string }) {
    // Si la persona ya lo borró a mano, no hay nada que deshacer.
    await this.deps.deleteItem.execute(command);
  }
}
