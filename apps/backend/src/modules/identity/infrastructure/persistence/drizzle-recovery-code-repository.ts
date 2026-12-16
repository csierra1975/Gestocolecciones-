import { and, count, eq, isNull } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { RecoveryCodeRepository } from '../../application/ports/recovery-code-repository.js';
import { userRecoveryCodes } from './identity.schema.js';

export class DrizzleRecoveryCodeRepository implements RecoveryCodeRepository {
  constructor(private readonly db: Database) {}

  async replaceAll(userId: string, codeHashes: readonly string[], now: Date): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.delete(userRecoveryCodes).where(eq(userRecoveryCodes.userId, userId));
      if (codeHashes.length > 0) {
        await tx
          .insert(userRecoveryCodes)
          .values(codeHashes.map((codeHash) => ({ userId, codeHash, createdAt: now })));
      }
    });
  }

  async consume(userId: string, codeHash: string, now: Date): Promise<boolean> {
    const updated = await this.db
      .update(userRecoveryCodes)
      .set({ usedAt: now })
      .where(
        and(
          eq(userRecoveryCodes.userId, userId),
          eq(userRecoveryCodes.codeHash, codeHash),
          isNull(userRecoveryCodes.usedAt),
        ),
      )
      .returning({ userId: userRecoveryCodes.userId });
    return updated.length > 0;
  }

  async countUnused(userId: string): Promise<number> {
    const [row] = await this.db
      .select({ value: count() })
      .from(userRecoveryCodes)
      .where(and(eq(userRecoveryCodes.userId, userId), isNull(userRecoveryCodes.usedAt)));
    return row?.value ?? 0;
  }

  async deleteAll(userId: string): Promise<void> {
    await this.db.delete(userRecoveryCodes).where(eq(userRecoveryCodes.userId, userId));
  }
}
