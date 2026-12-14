import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { GetCollectionType } from '../../type-system/index.js';
import { Collection } from '../domain/collection.js';
import type { CollectionRepository } from './ports/collection-repository.js';

export interface CreateCollectionCommand {
  readonly userId: string;
  readonly typeId: string;
  readonly name: string;
  readonly description?: string | null;
  readonly currency?: string;
}

/** Crea una colección del usuario autenticado con la versión vigente de su tipo. */
export class CreateCollection {
  constructor(
    private readonly types: GetCollectionType,
    private readonly collections: CollectionRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(command: CreateCollectionCommand): Promise<Result<Collection, ValidationError>> {
    const type = this.types.execute({ typeId: command.typeId });
    if (!type.ok) {
      return err(new ValidationError([{ path: 'typeId', code: 'unknown_collection_type' }]));
    }
    const collection = Collection.create({
      id: this.ids.next(),
      ownerId: command.userId,
      typeId: type.value.id,
      typeVersion: type.value.version,
      name: command.name,
      description: command.description ?? null,
      ...(command.currency ? { currency: command.currency } : {}),
      now: this.clock.now(),
    });
    if (!collection.ok) return collection;
    await this.collections.insert(collection.value);
    return ok(collection.value);
  }
}
