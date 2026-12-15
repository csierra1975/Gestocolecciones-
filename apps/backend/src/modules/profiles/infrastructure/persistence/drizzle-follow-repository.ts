import { and, count, desc, eq, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type {
  FollowCounts,
  FollowPage,
  FollowPageRequest,
  FollowRepository,
} from '../../application/ports/follow-repository.js';
import { Profile } from '../../domain/profile.js';
import { follows, profiles } from './profiles.schema.js';

/** Seguimientos en PostgreSQL; las listas se unen con `profiles` para dar la cara pública. */
export class DrizzleFollowRepository implements FollowRepository {
  constructor(private readonly db: Database) {}

  async add(followerId: string, followeeId: string, at: Date): Promise<boolean> {
    const inserted = await this.db
      .insert(follows)
      .values({ followerId, followeeId, createdAt: at })
      .onConflictDoNothing()
      .returning({ id: follows.followerId });
    return inserted.length === 1;
  }

  async remove(followerId: string, followeeId: string): Promise<void> {
    await this.db
      .delete(follows)
      .where(and(eq(follows.followerId, followerId), eq(follows.followeeId, followeeId)));
  }

  async isFollowing(followerId: string, followeeId: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: follows.followerId })
      .from(follows)
      .where(and(eq(follows.followerId, followerId), eq(follows.followeeId, followeeId)))
      .limit(1);
    return rows.length === 1;
  }

  async counts(userId: string): Promise<FollowCounts> {
    const [followers] = await this.db
      .select({ total: count() })
      .from(follows)
      .where(eq(follows.followeeId, userId));
    const [following] = await this.db
      .select({ total: count() })
      .from(follows)
      .where(eq(follows.followerId, userId));
    return { followers: followers?.total ?? 0, following: following?.total ?? 0 };
  }

  async followeeIds(userId: string): Promise<readonly string[]> {
    const rows = await this.db
      .select({ id: follows.followeeId })
      .from(follows)
      .where(eq(follows.followerId, userId));
    return rows.map((row) => row.id);
  }

  followers(userId: string, page: FollowPageRequest): Promise<FollowPage> {
    return this.page(follows.followeeId, follows.followerId, userId, page);
  }

  following(userId: string, page: FollowPageRequest): Promise<FollowPage> {
    return this.page(follows.followerId, follows.followeeId, userId, page);
  }

  /** `self` es la columna de la persona del perfil; `other`, la de quien se lista. */
  private async page(
    self: AnyPgColumn,
    other: AnyPgColumn,
    userId: string,
    page: FollowPageRequest,
  ): Promise<FollowPage> {
    const conditions: SQL[] = [eq(self, userId)];
    if (page.after) {
      conditions.push(
        sql`(${follows.createdAt}, ${other}) < (${new Date(page.after.value)}, ${page.after.id})`,
      );
    }
    const rows = await this.db
      .select({ profile: profiles, followedAt: follows.createdAt })
      .from(follows)
      .innerJoin(profiles, eq(profiles.userId, other))
      .where(and(...conditions))
      .orderBy(desc(follows.createdAt), desc(other))
      .limit(page.limit + 1);
    const found = rows.slice(0, page.limit);
    const last = rows.length > page.limit ? found.at(-1) : undefined;
    return {
      profiles: found.map((row) => Profile.restore(row.profile)),
      next: last ? { value: last.followedAt.toISOString(), id: last.profile.userId } : null,
    };
  }
}
