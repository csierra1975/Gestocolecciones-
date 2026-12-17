import { and, eq, isNull } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { RefreshSessionRepository } from '../../application/ports/refresh-session-repository.js';
import {
  REVOCATION_REASONS,
  RefreshSession,
  type RevocationReason,
} from '../../domain/refresh-session.js';
import { refreshTokens, type RefreshTokenRow } from './identity.schema.js';

export class DrizzleRefreshSessionRepository implements RefreshSessionRepository {
  constructor(private readonly db: Database) {}

  async save(session: RefreshSession): Promise<void> {
    const row = session.toSnapshot();
    await this.db
      .insert(refreshTokens)
      .values(row)
      .onConflictDoUpdate({
        target: refreshTokens.id,
        set: { revokedAt: row.revokedAt, revokedReason: row.revokedReason },
      });
  }

  async findByHash(tokenHash: string): Promise<RefreshSession | null> {
    const [row] = await this.db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);
    return row ? toDomain(row) : null;
  }

  async revokeIfActive(sessionId: string, now: Date, reason: RevocationReason): Promise<boolean> {
    const revoked = await this.db
      .update(refreshTokens)
      .set({ revokedAt: now, revokedReason: reason })
      .where(and(eq(refreshTokens.id, sessionId), isNull(refreshTokens.revokedAt)))
      .returning({ id: refreshTokens.id });
    return revoked.length === 1;
  }

  async revokeFamily(familyId: string, now: Date, reason: RevocationReason): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: now, revokedReason: reason })
      .where(and(eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)));
  }

  async revokeAllForUser(userId: string, now: Date, reason: RevocationReason): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: now, revokedReason: reason })
      .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
  }
}

function toDomain(row: RefreshTokenRow): RefreshSession {
  const reason = row.revokedReason;
  if (reason !== null && !(REVOCATION_REASONS as readonly string[]).includes(reason)) {
    throw new Error('refresh_tokens.revoked_reason con valor inesperado');
  }
  return RefreshSession.restore({ ...row, revokedReason: reason as RevocationReason | null });
}
