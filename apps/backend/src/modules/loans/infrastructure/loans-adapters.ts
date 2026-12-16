import type { FindTradableItem } from '../../collections/index.js';
import type { FindProfiles } from '../../profiles/index.js';
import type {
  Directory,
  Inventory,
  LendableItem,
  PersonRef,
} from '../application/ports/inventory.js';

/** Ítems, a través del caso de uso que exporta collections. */
export class CollectionsInventory implements Inventory {
  constructor(private readonly findItem: FindTradableItem) {}

  async find(itemId: string): Promise<LendableItem | null> {
    const found = await this.findItem.execute({ itemId });
    return found.ok
      ? { id: found.value.id, ownerId: found.value.ownerId, title: found.value.title }
      : null;
  }
}

/** Perfiles, a través del caso de uso que exporta profiles. */
export class ProfilesDirectory implements Directory {
  constructor(private readonly findProfiles: FindProfiles) {}

  async find(userId: string): Promise<PersonRef | null> {
    const [profile] = await this.findProfiles.execute({ userIds: [userId] });
    if (!profile) return null;
    const p = profile.toProps();
    return { handle: p.handle, displayName: p.displayName };
  }
}
