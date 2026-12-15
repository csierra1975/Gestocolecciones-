import type { AreBlocked } from '../../moderation/index.js';
import type { FindProfiles, GetPublicProfile } from '../../profiles/index.js';
import type { Blocks, Directory, PersonRef } from '../application/ports/directory.js';

/** Perfiles públicos, a través de los casos de uso que exporta profiles. */
export class ProfilesDirectory implements Directory {
  constructor(
    private readonly findProfiles: FindProfiles,
    private readonly getProfile: GetPublicProfile,
  ) {}

  async findByHandle(handle: string): Promise<PersonRef | null> {
    const found = await this.getProfile.execute({ handle });
    return found.ok ? toPerson(found.value.toProps()) : null;
  }

  async find(userIds: readonly string[]): Promise<PersonRef[]> {
    const profiles = await this.findProfiles.execute({ userIds });
    return profiles.map((profile) => toPerson(profile.toProps()));
  }
}

function toPerson(p: {
  userId: string;
  handle: string;
  displayName: string | null;
  createdAt: Date;
}): PersonRef {
  return { userId: p.userId, handle: p.handle, displayName: p.displayName, since: p.createdAt };
}

/** Bloqueos, a través del caso de uso que exporta moderation. */
export class ModerationBlocks implements Blocks {
  constructor(private readonly query: AreBlocked) {}

  areBlocked(firstId: string, secondId: string): Promise<boolean> {
    return this.query.execute({ firstId, secondId });
  }
}
