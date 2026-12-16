import type { CountChallengesWon } from '../../challenges/index.js';
import type { CountCataloguedItems } from '../../collections/index.js';
import type { FindProfiles, GetPublicProfile } from '../../profiles/index.js';
import type { HasCompletedSet } from '../../sets/index.js';
import type { CountRatingsGiven } from '../../social/index.js';
import type { CountCompletedTrades } from '../../trading/index.js';
import type {
  AchievementFacts,
  AchievementPeople,
  PersonRef,
} from '../application/ports/achievement-sources.js';
import type { AchievementFact } from '../domain/achievement-rules.js';

/** Las cifras de cada logro, a través de los casos de uso que exportan los otros módulos. */
export class ModuleAchievementFacts implements AchievementFacts {
  constructor(
    private readonly catalogued: CountCataloguedItems,
    private readonly sets: HasCompletedSet,
    private readonly trades: CountCompletedTrades,
    private readonly ratings: CountRatingsGiven,
    private readonly challenges: CountChallengesWon,
  ) {}

  async valueOf(fact: AchievementFact, userId: string): Promise<number> {
    switch (fact) {
      case 'cataloguedItems':
        return this.catalogued.execute({ userId });
      case 'completedSets':
        return (await this.sets.execute({ userId })) ? 1 : 0;
      case 'completedTrades':
        return this.trades.execute({ userId });
      case 'ratedTargets':
        return this.ratings.execute({ userId });
      case 'challengesWon':
        return this.challenges.execute({ userId });
    }
  }
}

/** Perfiles, a través de los casos de uso que exporta profiles. */
export class ProfilesAchievementPeople implements AchievementPeople {
  constructor(
    private readonly findProfiles: FindProfiles,
    private readonly getProfile: GetPublicProfile,
  ) {}

  async findByHandle(handle: string): Promise<PersonRef | null> {
    const found = await this.getProfile.execute({ handle });
    if (!found.ok) return null;
    const p = found.value.toProps();
    return { userId: p.userId, handle: p.handle, displayName: p.displayName };
  }

  async findById(userId: string): Promise<PersonRef | null> {
    const [profile] = await this.findProfiles.execute({ userIds: [userId] });
    if (!profile) return null;
    const p = profile.toProps();
    return { userId: p.userId, handle: p.handle, displayName: p.displayName };
  }
}
