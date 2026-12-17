import type { RefreshSessionRepository } from '../application/ports/refresh-session-repository.js';
import { RefreshSession, type RevocationReason } from '../domain/refresh-session.js';

export class InMemoryRefreshSessionRepository implements RefreshSessionRepository {
  private readonly sessions = new Map<string, RefreshSession>();

  save(session: RefreshSession): Promise<void> {
    this.sessions.set(session.id, copy(session));
    return Promise.resolve();
  }

  findByHash(tokenHash: string): Promise<RefreshSession | null> {
    const found = [...this.sessions.values()].find(
      (session) => session.toSnapshot().tokenHash === tokenHash,
    );
    return Promise.resolve(found ? copy(found) : null);
  }

  revokeIfActive(sessionId: string, now: Date, reason: RevocationReason): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    if (!session || session.toSnapshot().revokedAt !== null) {
      return Promise.resolve(false);
    }
    session.revoke(now, reason);
    return Promise.resolve(true);
  }

  revokeFamily(familyId: string, now: Date, reason: RevocationReason): Promise<void> {
    return this.revokeWhere((session) => session.familyId === familyId, now, reason);
  }

  revokeAllForUser(userId: string, now: Date, reason: RevocationReason): Promise<void> {
    return this.revokeWhere((session) => session.userId === userId, now, reason);
  }

  all(): RefreshSession[] {
    return [...this.sessions.values()].map(copy);
  }

  private revokeWhere(
    predicate: (session: RefreshSession) => boolean,
    now: Date,
    reason: RevocationReason,
  ): Promise<void> {
    for (const session of this.sessions.values()) {
      if (predicate(session)) {
        session.revoke(now, reason);
      }
    }
    return Promise.resolve();
  }
}

function copy(session: RefreshSession): RefreshSession {
  return RefreshSession.restore(session.toSnapshot());
}
