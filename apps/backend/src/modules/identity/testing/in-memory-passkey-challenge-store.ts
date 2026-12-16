import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type {
  PasskeyChallenge,
  PasskeyChallengeStore,
} from '../application/ports/passkey-challenge-store.js';

export class InMemoryPasskeyChallengeStore implements PasskeyChallengeStore {
  private readonly entries = new Map<string, { challenge: PasskeyChallenge; expiresAt: number }>();

  constructor(private readonly clock: Clock) {}

  save(id: string, challenge: PasskeyChallenge, ttlMs: number): Promise<void> {
    this.entries.set(id, { challenge, expiresAt: this.clock.now().getTime() + ttlMs });
    return Promise.resolve();
  }

  take(id: string): Promise<PasskeyChallenge | null> {
    const entry = this.entries.get(id);
    this.entries.delete(id);
    const alive = entry !== undefined && entry.expiresAt > this.clock.now().getTime();
    return Promise.resolve(alive ? entry.challenge : null);
  }
}
