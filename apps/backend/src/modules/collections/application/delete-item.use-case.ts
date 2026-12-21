import type { ConflictError, NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { itemLocked, itemNotFound } from './collection-errors.js';
import type { ItemQuery } from './get-item.use-case.js';
import type { ItemRepository } from './ports/item-repository.js';

/** Borrado físico de un ítem propio. Un ítem reservado por un acuerdo no se borra (ADR 072). */
export class DeleteItem {
  constructor(private readonly items: ItemRepository) {}

  async execute(command: ItemQuery): Promise<Result<void, NotFoundError | ConflictError>> {
    const deleted = await this.items.deleteOwned(
      command.collectionId,
      command.itemId,
      command.userId,
    );
    if (deleted) return ok(undefined);
    const found = await this.items.findOwned(command.collectionId, command.itemId, command.userId);
    return err(found?.locked ? itemLocked() : itemNotFound());
  }
}
