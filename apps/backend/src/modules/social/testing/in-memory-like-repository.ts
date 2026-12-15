import type { LikeRepository, LikeTarget } from '../application/ports/like-repository.js';

const key = (target: LikeTarget): string => `${target.kind}:${target.id}`;

/** Fake en memoria del puerto LikeRepository. */
export class InMemoryLikeRepository implements LikeRepository {
  private readonly likes = new Map<string, Set<string>>();

  add(userId: string, target: LikeTarget): Promise<void> {
    const users = this.likes.get(key(target)) ?? new Set<string>();
    users.add(userId);
    this.likes.set(key(target), users);
    return Promise.resolve();
  }

  remove(userId: string, target: LikeTarget): Promise<void> {
    this.likes.get(key(target))?.delete(userId);
    return Promise.resolve();
  }

  has(userId: string, target: LikeTarget): Promise<boolean> {
    return Promise.resolve(this.likes.get(key(target))?.has(userId) ?? false);
  }

  count(target: LikeTarget): Promise<number> {
    return Promise.resolve(this.likes.get(key(target))?.size ?? 0);
  }
}
