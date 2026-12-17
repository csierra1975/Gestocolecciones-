import type { AccountTokenRepository } from '../application/ports/account-token-repository.js';
import { AccountToken, type AccountTokenPurpose } from '../domain/account-token.js';

export class InMemoryAccountTokenRepository implements AccountTokenRepository {
  private readonly tokens = new Map<string, AccountToken>();

  save(token: AccountToken): Promise<void> {
    this.tokens.set(token.id, copy(token));
    return Promise.resolve();
  }

  findByHash(purpose: AccountTokenPurpose, tokenHash: string): Promise<AccountToken | null> {
    const token = [...this.tokens.values()].find(
      (candidate) =>
        candidate.purpose === purpose && candidate.toSnapshot().tokenHash === tokenHash,
    );
    return Promise.resolve(token ? copy(token) : null);
  }

  consume(tokenId: string, now: Date): Promise<boolean> {
    const token = this.tokens.get(tokenId);
    if (!token?.isUsable(now)) {
      return Promise.resolve(false);
    }
    this.tokens.set(tokenId, AccountToken.restore({ ...token.toSnapshot(), usedAt: now }));
    return Promise.resolve(true);
  }

  invalidateAll(userId: string, purpose: AccountTokenPurpose, now: Date): Promise<void> {
    for (const token of this.tokens.values()) {
      if (token.userId === userId && token.purpose === purpose && token.usedAt === null) {
        this.tokens.set(token.id, AccountToken.restore({ ...token.toSnapshot(), usedAt: now }));
      }
    }
    return Promise.resolve();
  }

  all(): AccountToken[] {
    return [...this.tokens.values()].map(copy);
  }
}

function copy(token: AccountToken): AccountToken {
  return AccountToken.restore(token.toSnapshot());
}
