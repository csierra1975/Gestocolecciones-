import type { GetItem } from '../../collections/index.js';
import type { ItemAccess } from '../application/ports/item-access.js';

/** Adaptador del puerto ItemAccess sobre el caso de uso GetItem del módulo collections. */
export class CollectionsItemAccess implements ItemAccess {
  constructor(private readonly getItem: GetItem) {}

  async isOwnedItem(query: {
    userId: string;
    collectionId: string;
    itemId: string;
  }): Promise<boolean> {
    const result = await this.getItem.execute({
      userId: query.userId,
      collectionId: query.collectionId,
      itemId: query.itemId,
    });
    return result.ok;
  }
}
