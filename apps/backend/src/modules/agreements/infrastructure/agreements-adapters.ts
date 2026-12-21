import type {
  FindTradableItem,
  HandOverReservedItems,
  ReleaseReservedItems,
  ReserveItems,
} from '../../collections/index.js';
import type { AreBlocked } from '../../moderation/index.js';
import type { FindProfiles, GetPublicProfile } from '../../profiles/index.js';
import type {
  AvailableItem,
  Blocks,
  Directory,
  Inventory,
  PersonRef,
} from '../application/ports/parties.js';

/** Ítems y reservas, a través de los casos de uso que exporta collections. */
export class CollectionsInventory implements Inventory {
  constructor(
    private readonly findItem: FindTradableItem,
    private readonly reserveItems: ReserveItems,
    private readonly releaseItems: ReleaseReservedItems,
    private readonly handOverItems: HandOverReservedItems,
  ) {}

  async find(itemId: string): Promise<AvailableItem | null> {
    const found = await this.findItem.execute({ itemId });
    return found.ok ? found.value : null;
  }

  reserve(
    agreementId: string,
    ownerId: string,
    itemIds: readonly string[],
  ): ReturnType<Inventory['reserve']> {
    return this.reserveItems.execute({ agreementId, ownerId, itemIds });
  }

  release(agreementId: string, itemIds: readonly string[]): Promise<void> {
    return this.releaseItems.execute({ agreementId, itemIds });
  }

  handOver(agreementId: string, itemIds: readonly string[]): Promise<void> {
    return this.handOverItems.execute({ agreementId, itemIds });
  }
}

/** Perfiles públicos, a través de los casos de uso que exporta profiles. */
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
