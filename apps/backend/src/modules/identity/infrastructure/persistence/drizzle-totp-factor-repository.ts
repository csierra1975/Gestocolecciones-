import { and, eq, isNull, lt, or } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { TotpFactorRepository } from '../../application/ports/totp-factor-repository.js';
import { TotpFactor } from '../../domain/totp-factor.js';
import { userTotpFactors } from './identity.schema.js';

export class DrizzleTotpFactorRepository implements TotpFactorRepository {
  constructor(private readonly db: Database) {}

  async findByUser(userId: string): Promise<TotpFactor | null> {
    const [row] = await this.db
      .select()
      .from(userTotpFactors)
      .where(eq(userTotpFactors.userId, userId))
      .limit(1);
    return row ? TotpFactor.restore(row) : null;
  }

  async save(factor: TotpFactor): Promise<void> {
    const { userId, ...rest } = factor.toSnapshot();
    await this.db
      .insert(userTotpFactors)
      .values({ userId, ...rest })
      .onConflictDoUpdate({ target: userTotpFactors.userId, set: rest });
  }

  async recordUse(userId: string, step: number): Promise<boolean> {
    const updated = await this.db
      .update(userTotpFactors)
      .set({ lastUsedStep: step })
      .where(
        and(
          eq(userTotpFactors.userId, userId),
          or(isNull(userTotpFactors.lastUsedStep), lt(userTotpFactors.lastUsedStep, step)),
        ),
      )
      .returning({ userId: userTotpFactors.userId });
    return updated.length > 0;
  }

  async delete(userId: string): Promise<void> {
    await this.db.delete(userTotpFactors).where(eq(userTotpFactors.userId, userId));
  }
}
