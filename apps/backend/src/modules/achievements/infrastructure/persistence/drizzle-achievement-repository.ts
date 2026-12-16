import { ACHIEVEMENT_CODES, type AchievementCode } from '@gestocolecciones/contracts';
import { and, asc, eq } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { AchievementRepository } from '../../application/ports/achievement-repository.js';
import { Achievement } from '../../domain/achievement.js';
import { achievements, type AchievementRow } from './achievements.schema.js';

const isCode = (code: string): code is AchievementCode =>
  (ACHIEVEMENT_CODES as readonly string[]).includes(code);

/** Una fila con un código que ya no existe (una regla retirada) no se enseña. */
const toAchievement = (row: AchievementRow): Achievement | null =>
  isCode(row.code)
    ? Achievement.restore({
        userId: row.userId,
        code: row.code,
        earnedAt: row.earnedAt,
        hidden: row.hidden,
      })
    : null;

export class DrizzleAchievementRepository implements AchievementRepository {
  constructor(private readonly db: Database) {}

  async grant(achievement: Achievement): Promise<boolean> {
    const inserted = await this.db
      .insert(achievements)
      .values({ ...achievement.toProps() })
      .onConflictDoNothing()
      .returning({ code: achievements.code });
    return inserted.length > 0;
  }

  async listByUser(userId: string): Promise<Achievement[]> {
    const rows = await this.db
      .select()
      .from(achievements)
      .where(eq(achievements.userId, userId))
      .orderBy(asc(achievements.earnedAt), asc(achievements.code));
    return rows.flatMap((row) => toAchievement(row) ?? []);
  }

  async find(userId: string, code: AchievementCode): Promise<Achievement | null> {
    const [row] = await this.db
      .select()
      .from(achievements)
      .where(and(eq(achievements.userId, userId), eq(achievements.code, code)))
      .limit(1);
    return row ? toAchievement(row) : null;
  }

  async save(achievement: Achievement): Promise<void> {
    const p = achievement.toProps();
    await this.db
      .update(achievements)
      .set({ hidden: p.hidden })
      .where(and(eq(achievements.userId, p.userId), eq(achievements.code, p.code)));
  }
}
