import { and, eq, gt, isNull } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { AccountTokenRepository } from '../../application/ports/account-token-repository.js';
import {
  ACCOUNT_TOKEN_PURPOSES,
  AccountToken,
  type AccountTokenPurpose,
} from '../../domain/account-token.js';
import { accountTokens, type AccountTokenRow } from './identity.schema.js';

export class DrizzleAccountTokenRepository implements AccountTokenRepository {
  constructor(private readonly db: Database) {}

  async save(token: AccountToken): Promise<void> {
    const { id, ...rest } = token.toSnapshot();
    await this.db
      .insert(accountTokens)
      .values({ id, ...rest })
      .onConflictDoUpdate({ target: accountTokens.id, set: { usedAt: rest.usedAt } });
  }

  async findByHash(purpose: AccountTokenPurpose, tokenHash: string): Promise<AccountToken | null> {
    const [row] = await this.db
      .select()
      .from(accountTokens)
      .where(and(eq(accountTokens.tokenHash, tokenHash), eq(accountTokens.purpose, purpose)))
      .limit(1);
    return row ? toDomain(row) : null;
  }

  async consume(tokenId: string, now: Date): Promise<boolean> {
    const consumed = await this.db
      .update(accountTokens)
      .set({ usedAt: now })
      .where(
        and(
          eq(accountTokens.id, tokenId),
          isNull(accountTokens.usedAt),
          gt(accountTokens.expiresAt, now),
        ),
      )
      .returning({ id: accountTokens.id });
    return consumed.length === 1;
  }

  async invalidateAll(userId: string, purpose: AccountTokenPurpose, now: Date): Promise<void> {
    await this.db
      .update(accountTokens)
      .set({ usedAt: now })
      .where(
        and(
          eq(accountTokens.userId, userId),
          eq(accountTokens.purpose, purpose),
          isNull(accountTokens.usedAt),
        ),
      );
  }
}

function toDomain(row: AccountTokenRow): AccountToken {
  if (!(ACCOUNT_TOKEN_PURPOSES as readonly string[]).includes(row.purpose)) {
    throw new Error('account_tokens.purpose con valor inesperado');
  }
  return AccountToken.restore({ ...row, purpose: row.purpose as AccountTokenPurpose });
}
