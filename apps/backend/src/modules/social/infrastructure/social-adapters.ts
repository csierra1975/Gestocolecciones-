import type { FindPublicContent } from '../../collections/index.js';
import type { FindProfiles } from '../../profiles/index.js';
import type { AuthorRef, Authors, PublicTargets } from '../application/ports/social-sources.js';
import type { TargetKind } from '../domain/comment.js';

/** Qué es público, a través del caso de uso que exporta collections. */
export class CollectionsPublicTargets implements PublicTargets {
  constructor(private readonly findPublicContent: FindPublicContent) {}

  async isPublic(kind: TargetKind, id: string): Promise<boolean> {
    const content = await this.findPublicContent.execute(
      kind === 'collections'
        ? { collectionIds: [id], itemIds: [] }
        : { collectionIds: [], itemIds: [id] },
    );
    return kind === 'collections' ? content.collections.length > 0 : content.items.length > 0;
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
