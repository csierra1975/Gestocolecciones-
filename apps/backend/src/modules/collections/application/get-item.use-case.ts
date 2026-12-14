import type { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { Item } from '../domain/item.js';
import { itemNotFound } from './collection-errors.js';
import type { ItemRepository } from './ports/item-repository.js';

export interface ItemQuery {
  readonly userId: string;
  readonly collectionId: string;
  readonly itemId: string;
}

/** Detalle de un ítem propio. */
export class GetItem {
  constructor(private readonly items: ItemRepository) {}

  async execute(query: ItemQuery): Promise<Result<Item, NotFoundError>> {
    const item = await this.items.findOwned(query.collectionId, query.itemId, query.userId);
    return item ? ok(item) : err(itemNotFound());
  }
}
