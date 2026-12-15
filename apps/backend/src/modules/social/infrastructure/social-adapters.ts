import type { FindPublicContent } from '../../collections/index.js';
import type { FindProfiles } from '../../profiles/index.js';
import type {
  AuthorRef,
  Authors,
  PublicTarget,
  PublicTargets,
} from '../application/ports/social-sources.js';
import type { TargetKind } from '../domain/comment.js';

/** Qué es público, a través del caso de uso que exporta collections. */
export class CollectionsPublicTargets implements PublicTargets {
  constructor(private readonly findPublicContent: FindPublicContent) {}

  async isPublic(kind: TargetKind, id: string): Promise<boolean> {
    return (await this.locate(kind, id)) !== null;
  }

  async locate(kind: TargetKind, id: string): Promise<PublicTarget | null> {
    const content = await this.findPublicContent.execute(
      kind === 'collections'
        ? { collectionIds: [id], itemIds: [] }
        : { collectionIds: [], itemIds: [id] },
    );
    const item = content.items[0];
    // Un ítem es de quien tiene su colección.
    const collection =
      kind === 'collections'
        ? content.collections[0]
        : content.collections.find((c) => c.id === item?.collectionId);
    return collection ? { ownerId: collection.ownerId, collectionId: collection.id } : null;
  }
}

/** Perfiles públicos, a través del caso de uso que exporta profiles. */
export class ProfilesAuthors implements Authors {
  constructor(private readonly findProfiles: FindProfiles) {}

  async find(userIds: readonly string[]): Promise<AuthorRef[]> {
    const profiles = await this.findProfiles.execute({ userIds });
    return profiles.map((profile) => {
      const p = profile.toProps();
      return { userId: p.userId, handle: p.handle, displayName: p.displayName, since: p.createdAt };
    });
  }
}
