import type { ChallengeEntryKind } from '@gestocolecciones/contracts';
import type { FindPublicContent } from '../../collections/index.js';
import type { FindProfiles } from '../../profiles/index.js';
import type {
  ChallengePeople,
  PersonRef,
  PublicTarget,
  PublicTargets,
} from '../application/ports/challenge-sources.js';

/** Lo público ahora mismo, a través del caso de uso que exporta collections. */
export class CollectionsPublicTargets implements PublicTargets {
  constructor(private readonly content: FindPublicContent) {}

  async find(
    targets: readonly { kind: ChallengeEntryKind; id: string }[],
  ): Promise<readonly PublicTarget[]> {
    if (targets.length === 0) return [];
    const found = await this.content.execute({
      collectionIds: targets.filter((t) => t.kind === 'collection').map((t) => t.id),
      itemIds: targets.filter((t) => t.kind === 'item').map((t) => t.id),
    });
    const wanted = new Set(targets.map((t) => `${t.kind}:${t.id}`));
    return [
      ...found.collections
        .filter((c) => wanted.has(`collection:${c.id}`))
        .map((c): PublicTarget => ({
          kind: 'collection',
          id: c.id,
          ownerId: c.ownerId,
          collectionId: c.id,
          title: c.name,
        })),
      ...found.items.map((i): PublicTarget => ({
        kind: 'item',
        id: i.id,
        ownerId: i.ownerId,
        collectionId: i.collectionId,
        title: i.details().title,
      })),
    ];
  }
}

/** Perfiles, a través del caso de uso que exporta profiles. */
export class ProfilesChallengePeople implements ChallengePeople {
  constructor(private readonly profiles: FindProfiles) {}

  async find(userIds: readonly string[]): Promise<readonly PersonRef[]> {
    if (userIds.length === 0) return [];
    return (await this.profiles.execute({ userIds })).map((profile) => {
      const p = profile.toProps();
      return { userId: p.userId, handle: p.handle, displayName: p.displayName };
    });
  }
}
