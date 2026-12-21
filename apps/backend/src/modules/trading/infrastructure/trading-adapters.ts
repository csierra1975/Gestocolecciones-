import { ok } from '../../../shared-kernel/domain/result.js';
import type {
  CopyItemToCollection,
  DeleteItem,
  FindTradableItem,
  GetCollection,
  ReleaseTradedItem,
  RestoreTradedItem,
} from '../../collections/index.js';
import type { AreBlocked, CountConfirmedReports } from '../../moderation/index.js';
import type { FindProfiles, GetPublicProfile } from '../../profiles/index.js';
import type {
  Blocks,
  ConductRecord,
  CopiedItem,
  Directory,
  Inventory,
  InventoryItem,
  PersonRef,
} from '../application/ports/inventory.js';

/** Colecciones e ítems, a través de los casos de uso que exporta collections. */
export class CollectionsInventory implements Inventory {
  constructor(
    private readonly findTradable: FindTradableItem,
    private readonly getCollection: GetCollection,
    private readonly copyItem: CopyItemToCollection,
    private readonly releaseItem: ReleaseTradedItem,
    private readonly deleteItem: DeleteItem,
    private readonly restoreItem: RestoreTradedItem,
  ) {}

  async find(itemId: string): Promise<InventoryItem | null> {
    const found = await this.findTradable.execute({ itemId });
    return found.ok ? found.value : null;
  }

  async collectionType(userId: string, collectionId: string): Promise<string | null> {
    const found = await this.getCollection.execute({ userId, collectionId });
    return found.ok ? found.value.typeId : null;
  }

  async copy(
    sourceItemId: string,
    targetUserId: string,
    targetCollectionId: string,
  ): ReturnType<Inventory['copy']> {
    const copied = await this.copyItem.execute({ sourceItemId, targetUserId, targetCollectionId });
    return copied.ok
      ? ok({ id: copied.value.id, collectionId: copied.value.collectionId, ownerId: targetUserId })
      : copied;
  }

  async release(itemId: string, ownerId: string): ReturnType<Inventory['release']> {
    return this.releaseItem.execute({ itemId, ownerId });
  }

  async restore(itemId: string, ownerId: string): Promise<void> {
    await this.restoreItem.execute({ itemId, ownerId });
  }

  async discard(copy: CopiedItem): Promise<void> {
    await this.deleteItem.execute({
      userId: copy.ownerId,
      collectionId: copy.collectionId,
      itemId: copy.id,
    });
  }
}

/** Perfiles públicos, a través del caso de uso que exporta profiles. */
export class ProfilesDirectory implements Directory {
  constructor(
    private readonly findProfiles: FindProfiles,
    private readonly getProfile: GetPublicProfile,
  ) {}

  async findByHandle(handle: string): Promise<PersonRef | null> {
    const found = await this.getProfile.execute({ handle });
    if (!found.ok) return null;
    const p = found.value.toProps();
    return { userId: p.userId, handle: p.handle, displayName: p.displayName, since: p.createdAt };
  }

  async find(userIds: readonly string[]): Promise<PersonRef[]> {
    const profiles = await this.findProfiles.execute({ userIds });
    return profiles.map((profile) => {
      const p = profile.toProps();
      return { userId: p.userId, handle: p.handle, displayName: p.displayName, since: p.createdAt };
    });
  }
}

/** Bloqueos, a través del caso de uso que exporta moderation. */
export class ModerationBlocks implements Blocks {
  constructor(private readonly query: AreBlocked) {}

  areBlocked(firstId: string, secondId: string): Promise<boolean> {
    return this.query.execute({ firstId, secondId });
  }
}

/** Denuncias confirmadas, a través del caso de uso que exporta moderation. */
export class ModerationConductRecord implements ConductRecord {
  constructor(private readonly query: CountConfirmedReports) {}

  confirmedReportsAgainst(userId: string): Promise<number> {
    return this.query.execute({ userId });
  }
}
