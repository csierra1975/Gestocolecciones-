import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { OAuthStateStore, PendingOAuthFlow } from '../application/ports/oauth-state-store.js';

export class InMemoryOAuthStateStore implements OAuthStateStore {
  private readonly entries = new Map<string, { flow: PendingOAuthFlow; expiresAt: number }>();

  constructor(private readonly clock: Clock) {}

  save(state: string, flow: PendingOAuthFlow, ttlMs: number): Promise<void> {
    this.entries.set(state, { flow, expiresAt: this.clock.now().getTime() + ttlMs });
    return Promise.resolve();
  }

  take(state: string): Promise<PendingOAuthFlow | null> {
    const entry = this.entries.get(state);
    this.entries.delete(state);
    const alive = entry !== undefined && entry.expiresAt > this.clock.now().getTime();
    return Promise.resolve(alive ? entry.flow : null);
  }
}
