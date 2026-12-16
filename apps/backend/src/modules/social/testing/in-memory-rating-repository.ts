import type { LikeTarget } from '../application/ports/like-repository.js';
import type { RatingAggregate, RatingRepository } from '../application/ports/rating-repository.js';
import { median } from '../domain/rating.js';

const key = (target: LikeTarget): string => `${target.kind}:${target.id}`;

/** Fake en memoria del puerto RatingRepository. */
export class InMemoryRatingRepository implements RatingRepository {
  /** destino -> dimensión -> persona -> voto. */
  private readonly votes = new Map<string, Map<string, Map<string, number>>>();

  private dimension(target: LikeTarget, dimension: string): Map<string, number> {
    const byDimension = this.votes.get(key(target)) ?? new Map<string, Map<string, number>>();
    this.votes.set(key(target), byDimension);
    const byUser = byDimension.get(dimension) ?? new Map<string, number>();
    byDimension.set(dimension, byUser);
    return byUser;
  }

  upsert(userId: string, target: LikeTarget, dimension: string, value: number): Promise<void> {
    this.dimension(target, dimension).set(userId, value);
    return Promise.resolve();
  }

  remove(userId: string, target: LikeTarget, dimension: string): Promise<void> {
    this.dimension(target, dimension).delete(userId);
    return Promise.resolve();
  }

  mine(userId: string, target: LikeTarget): Promise<{ dimension: string; value: number }[]> {
    const found: { dimension: string; value: number }[] = [];
    for (const [dimension, byUser] of this.votes.get(key(target)) ?? []) {
      const value = byUser.get(userId);
      if (value !== undefined) found.push({ dimension, value });
    }
    return Promise.resolve(found);
  }

  countTargetsRatedBy(userId: string): Promise<number> {
    let total = 0;
    for (const byDimension of this.votes.values()) {
      if ([...byDimension.values()].some((byUser) => byUser.has(userId))) total += 1;
    }
    return Promise.resolve(total);
  }

  aggregates(target: LikeTarget): Promise<RatingAggregate[]> {
    const found: RatingAggregate[] = [];
    for (const [dimension, byUser] of this.votes.get(key(target)) ?? []) {
      const values = [...byUser.values()];
      const mid = median(values);
      if (mid !== null) found.push({ dimension, votes: values.length, median: mid });
    }
    return Promise.resolve(found);
  }
}
