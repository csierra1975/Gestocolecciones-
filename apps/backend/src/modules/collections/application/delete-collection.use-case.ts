import type { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { collectionNotFound } from './collection-errors.js';
import type { CollectionRepository } from './ports/collection-repository.js';

/** Borra una colección del usuario y, en cascada, sus ítems. */
export class DeleteCollection {
  constructor(private readonly collections: CollectionRepository) {}

  async execute(command: {
    userId: string;
    collectionId: string;
  }): Promise<Result<void, NotFoundError>> {
    const deleted = await this.collections.deleteOwned(command.collectionId, command.userId);
    return deleted ? ok(undefined) : err(collectionNotFound());
  }
}
