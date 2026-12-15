import type { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type {
  GetSharedCollection,
  ListPublicCollections,
  SharedCollection,
} from '../../collections/index.js';
import type { GetMyProfile, GetPublicProfile, Profile } from '../../profiles/index.js';

export interface ProfileCollections {
  readonly collections: readonly SharedCollection[];
  readonly totals: { readonly collections: number; readonly items: number };
}

export interface PublicCollectionWithOwner {
  readonly shared: SharedCollection;
  /** Perfil de quien la comparte; null si aún no ha creado el suyo. */
  readonly owner: Profile | null;
}

/** Colecciones públicas de un perfil, con sus contadores (las de enlace no salen). */
export class ListProfileCollections {
  constructor(
    private readonly profiles: GetPublicProfile,
    private readonly collections: ListPublicCollections,
  ) {}

  async execute(query: { handle: string }): Promise<Result<ProfileCollections, NotFoundError>> {
    const profile = await this.profiles.execute(query);
    if (!profile.ok) return profile;
    const collections = await this.collections.execute({ ownerId: profile.value.userId });
    return ok({
      collections,
      totals: {
        collections: collections.length,
        items: collections.reduce((sum, c) => sum + c.itemCount, 0),
      },
    });
  }
}

/** Colección compartida junto con el perfil público de su dueña. */
export class GetPublicCollection {
  constructor(
    private readonly collections: GetSharedCollection,
    private readonly profiles: GetMyProfile,
  ) {}

  async execute(query: {
    collectionId: string;
  }): Promise<Result<PublicCollectionWithOwner, NotFoundError>> {
    const shared = await this.collections.execute(query);
    if (!shared.ok) return err(shared.error);
    const owner = await this.profiles.execute({ userId: shared.value.collection.ownerId });
    return ok({ shared: shared.value, owner: owner.ok ? owner.value : null });
  }
}
