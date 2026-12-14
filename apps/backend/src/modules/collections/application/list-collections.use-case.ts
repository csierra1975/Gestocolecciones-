import type { Collection } from '../domain/collection.js';
import type { CollectionRepository } from './ports/collection-repository.js';

/** Colecciones del usuario autenticado. */
export class ListCollections {
  constructor(private readonly collections: CollectionRepository) {}

  execute(query: { userId: string }): Promise<readonly Collection[]> {
    return this.collections.listOwned(query.userId);
  }
}
