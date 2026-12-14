import type { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { Collection } from '../domain/collection.js';
import { collectionNotFound } from './collection-errors.js';
import type { CollectionRepository } from './ports/collection-repository.js';

/** Una colección del usuario autenticado; la de otro usuario no existe para él. */
export class GetCollection {
  constructor(private readonly collections: CollectionRepository) {}

  async execute(query: {
    userId: string;
    collectionId: string;
  }): Promise<Result<Collection, NotFoundError>> {
    const collection = await this.collections.findOwned(query.collectionId, query.userId);
    return collection ? ok(collection) : err(collectionNotFound());
  }
}
