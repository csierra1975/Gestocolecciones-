import {
  ConflictError,
  type NotFoundError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { collectionNotFound } from './collection-errors.js';
import type { CollectionRepository } from './ports/collection-repository.js';
import type { ItemRepository } from './ports/item-repository.js';

/**
 * Borra una colección del usuario y, en cascada, sus ítems. No se borra mientras alguno de sus
 * ítems esté reservado por un acuerdo abierto (ADR 072).
 */
export class DeleteCollection {
  constructor(
    private readonly collections: CollectionRepository,
    private readonly items: ItemRepository,
  ) {}

  async execute(command: {
    userId: string;
    collectionId: string;
  }): Promise<Result<void, NotFoundError | ConflictError>> {
    const collection = await this.collections.findOwned(command.collectionId, command.userId);
    if (!collection) return err(collectionNotFound());
    if (await this.items.hasReserved(collection.id)) {
      return err(new ConflictError('collection_has_locked_items'));
    }
    const deleted = await this.collections.deleteOwned(command.collectionId, command.userId);
    return deleted ? ok(undefined) : err(collectionNotFound());
  }
}
