import type { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { itemNotFound } from './collection-errors.js';
import type { ItemQuery } from './get-item.use-case.js';
import type { ItemRepository } from './ports/item-repository.js';

/** Borrado físico de un ítem propio. */
export class DeleteItem {
  constructor(private readonly items: ItemRepository) {}

  async execute(command: ItemQuery): Promise<Result<void, NotFoundError>> {
    const deleted = await this.items.deleteOwned(
      command.collectionId,
      command.itemId,
      command.userId,
    );
    return deleted ? ok(undefined) : err(itemNotFound());
  }
}
