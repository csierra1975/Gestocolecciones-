import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { LikeTarget } from '../../application/ports/like-repository.js';
import type {
  RatingAggregate,
  RatingRepository,
} from '../../application/ports/rating-repository.js';
import { ratings } from './social.schema.js';

export class DrizzleRatingRepository implements RatingRepository {
  constructor(private readonly db: Database) {}

  async upsert(
    userId: string,
    target: LikeTarget,
    dimension: string,
    value: number,
    at: Date,
  ): Promise<void> {
    await this.db
      .insert(ratings)
      .values({
        userId,
        targetKind: target.kind,
        targetId: target.id,
        dimension,
        value,
        createdAt: at,
        updatedAt: at,
      })
      .onConflictDoUpdate({
        target: [ratings.userId, ratings.targetKind, ratings.targetId, ratings.dimension],
        set: { value, updatedAt: at },
      });
  }

  async remove(userId: string, target: LikeTarget, dimension: string): Promise<void> {
    await this.db
      .delete(ratings)
      .where(
        and(
          eq(ratings.userId, userId),
          eq(ratings.targetKind, target.kind),
          eq(ratings.targetId, target.id),
          eq(ratings.dimension, dimension),
        ),
      );
  }

  async mine(userId: string, target: LikeTarget): Promise<{ dimension: string; value: number }[]> {
    return this.db
      .select({ dimension: ratings.dimension, value: ratings.value })
      .from(ratings)
      .where(
        and(
          eq(ratings.userId, userId),
          eq(ratings.targetKind, target.kind),
          eq(ratings.targetId, target.id),
        ),
      );
  }

  async countTargetsRatedBy(userId: string): Promise<number> {
    const [row] = await this.db
      .select({
        total: sql<number>`count(distinct (${ratings.targetKind}, ${ratings.targetId}))::int`,
      })
      .from(ratings)
      .where(eq(ratings.userId, userId));
    return row?.total ?? 0;
  }

  async aggregates(target: LikeTarget): Promise<RatingAggregate[]> {
    const rows = await this.db
      .select({
        dimension: ratings.dimension,
        votes: sql<number>`count(*)::int`,
        median: sql<number>`(percentile_cont(0.5) within group (order by ${ratings.value}))::float8`,
      })
      .from(ratings)
      .where(and(eq(ratings.targetKind, target.kind), eq(ratings.targetId, target.id)))
      .groupBy(ratings.dimension);
    return rows;
  }
}
