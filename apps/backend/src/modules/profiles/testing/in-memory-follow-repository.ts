import type {
  FollowCounts,
  FollowPage,
  FollowPageRequest,
  FollowRepository,
} from '../application/ports/follow-repository.js';
import type { ProfileRepository } from '../application/ports/profile-repository.js';
import type { Profile } from '../domain/profile.js';

interface StoredFollow {
  readonly followerId: string;
  readonly followeeId: string;
  readonly createdAt: Date;
}

/** Seguimientos en memoria con la misma semántica que el repositorio de PostgreSQL. */
export class InMemoryFollowRepository implements FollowRepository {
  private readonly rows = new Map<string, StoredFollow>();

  constructor(private readonly profiles: ProfileRepository) {}

  add(followerId: string, followeeId: string, at: Date): Promise<boolean> {
    const key = `${followerId}:${followeeId}`;
    if (this.rows.has(key)) return Promise.resolve(false);
    this.rows.set(key, { followerId, followeeId, createdAt: at });
    return Promise.resolve(true);
  }

  remove(followerId: string, followeeId: string): Promise<void> {
    this.rows.delete(`${followerId}:${followeeId}`);
    return Promise.resolve();
  }

  isFollowing(followerId: string, followeeId: string): Promise<boolean> {
    return Promise.resolve(this.rows.has(`${followerId}:${followeeId}`));
  }

  counts(userId: string): Promise<FollowCounts> {
    const all = [...this.rows.values()];
    return Promise.resolve({
      followers: all.filter((f) => f.followeeId === userId).length,
      following: all.filter((f) => f.followerId === userId).length,
    });
  }

  followeeIds(userId: string): Promise<readonly string[]> {
    return Promise.resolve(
      [...this.rows.values()].filter((f) => f.followerId === userId).map((f) => f.followeeId),
    );
  }

  followers(userId: string, page: FollowPageRequest): Promise<FollowPage> {
    return this.page(
      [...this.rows.values()].filter((f) => f.followeeId === userId),
      (f) => f.followerId,
      page,
    );
  }

  following(userId: string, page: FollowPageRequest): Promise<FollowPage> {
    return this.page(
      [...this.rows.values()].filter((f) => f.followerId === userId),
      (f) => f.followeeId,
      page,
    );
  }

  private async page(
    rows: StoredFollow[],
    otherOf: (f: StoredFollow) => string,
    page: FollowPageRequest,
  ): Promise<FollowPage> {
    const key = (f: StoredFollow) => [f.createdAt.toISOString(), otherOf(f)] as const;
    const before = (a: readonly [string, string], b: readonly [string, string]) =>
      a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
    const after = page.after ? ([page.after.value, page.after.id] as const) : null;
    const sorted = rows
      .sort((a, b) => (before(key(a), key(b)) ? 1 : before(key(b), key(a)) ? -1 : 0))
      .filter((f) => !after || before(key(f), after));
    const found: { follow: StoredFollow; profile: Profile }[] = [];
    for (const follow of sorted) {
      const profile = await this.profiles.findByUserId(otherOf(follow));
      if (profile) found.push({ follow, profile });
    }
    const items = found.slice(0, page.limit);
    const last = found.length > page.limit ? items.at(-1) : undefined;
    return {
      profiles: items.map((i) => i.profile),
      next: last ? { value: last.follow.createdAt.toISOString(), id: otherOf(last.follow) } : null,
    };
  }
}
