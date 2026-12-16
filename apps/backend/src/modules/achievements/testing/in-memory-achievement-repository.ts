import type { AchievementCode } from '@gestocolecciones/contracts';
import type { AchievementRepository } from '../application/ports/achievement-repository.js';
import { Achievement } from '../domain/achievement.js';

const key = (userId: string, code: string) => `${userId}:${code}`;

/** Fake en memoria del puerto AchievementRepository. */
export class InMemoryAchievementRepository implements AchievementRepository {
  private readonly rows = new Map<string, Achievement>();

  grant(achievement: Achievement): Promise<boolean> {
    const p = achievement.toProps();
    if (this.rows.has(key(p.userId, p.code))) return Promise.resolve(false);
    this.rows.set(key(p.userId, p.code), Achievement.restore(p));
    return Promise.resolve(true);
  }

  listByUser(userId: string): Promise<Achievement[]> {
    return Promise.resolve(
      [...this.rows.values()]
        .map((a) => a.toProps())
        .filter((p) => p.userId === userId)
        .sort((a, b) => a.earnedAt.getTime() - b.earnedAt.getTime() || a.code.localeCompare(b.code))
        .map((p) => Achievement.restore(p)),
    );
  }

  find(userId: string, code: AchievementCode): Promise<Achievement | null> {
    const found = this.rows.get(key(userId, code));
    return Promise.resolve(found ? Achievement.restore(found.toProps()) : null);
  }

  save(achievement: Achievement): Promise<void> {
    const p = achievement.toProps();
    if (this.rows.has(key(p.userId, p.code)))
      this.rows.set(key(p.userId, p.code), Achievement.restore(p));
    return Promise.resolve();
  }
}
