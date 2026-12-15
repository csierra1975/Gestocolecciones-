import { and, count, eq } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { LikeRepository, LikeTarget } from '../../application/ports/like-repository.js';
import { likes } from './social.schema.js';

export class DrizzleLikeRepository implements LikeRepository {
  constructor(private readonly db: Database) {}

  async add(userId: string, target: LikeTarget, at: Date): Promise<void> {
    await this.db
      .insert(likes)
      .values({ userId, targetKind: target.kind, targetId: target.id, createdAt: at })
      .onConflictDoNothing();
  }

  async remove(userId: string, target: LikeTarget): Promise<void> {
    await this.db.delete(likes).where(matches(userId, target));
  }

  async has(userId: string, target: LikeTarget): Promise<boolean> {
    const [row] = await this.db
      .select({ id: likes.userId })
      .from(likes)
      .where(matches(userId, target))
      .limit(1);
    return row !== undefined;
  }

  async count(target: LikeTarget): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(likes)
      .where(and(eq(likes.targetKind, target.kind), eq(likes.targetId, target.id)));
    return row?.total ?? 0;
  }
}

const matches = (userId: string, target: LikeTarget) =>
  and(eq(likes.userId, userId), eq(likes.targetKind, target.kind), eq(likes.targetId, target.id));
