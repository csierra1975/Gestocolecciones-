import type { FindPublicContent } from '../../collections/index.js';
import type { FindProfiles, ListFollowees } from '../../profiles/index.js';
import type {
  ActorRef,
  CommunityLookup,
  PublicCollectionRef,
  PublicContentLookup,
  PublicItemRef,
} from '../application/ports/activity-sources.js';

/** Contenido público a través del caso de uso que exporta collections. */
export class CollectionsPublicContent implements PublicContentLookup {
  constructor(private readonly findPublicContent: FindPublicContent) {}

  async find(query: { collectionIds: readonly string[]; itemIds: readonly string[] }): Promise<{
    collections: PublicCollectionRef[];
    items: PublicItemRef[];
  }> {
    const content = await this.findPublicContent.execute(query);
    return {
      collections: content.collections.map((c) => ({ id: c.id, name: c.name })),
      items: content.items.map((item) => {
        const p = item.toProps();
        return {
          id: p.id,
          collectionId: p.collectionId,
          title: p.title,
          kind: p.kind,
          platformId: p.platformId,
        };
      }),
    };
  }
}

/** Perfiles y seguimientos a través de los casos de uso que exporta profiles. */
export class ProfilesCommunity implements CommunityLookup {
  constructor(
    private readonly findProfiles: FindProfiles,
    private readonly listFollowees: ListFollowees,
  ) {}

  async actors(userIds: readonly string[]): Promise<ActorRef[]> {
    const profiles = await this.findProfiles.execute({ userIds });
    return profiles.map((profile) => {
      const p = profile.toProps();
      return { userId: p.userId, handle: p.handle, displayName: p.displayName };
    });
  }

  followeeIds(userId: string): Promise<readonly string[]> {
    return this.listFollowees.execute({ userId });
  }
}
