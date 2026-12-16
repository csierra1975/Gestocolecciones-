import { createHash } from 'node:crypto';
import type { Redis } from 'ioredis';
import type {
  PasskeyChallenge,
  PasskeyChallengeStore,
} from '../application/ports/passkey-challenge-store.js';

/**
 * Retos WebAuthn en Redis con caducidad, compartidos entre instancias. `GETDEL` los gasta
 * en una sola operación. Si Redis falla, falla la ceremonia: aquí no hay fail-open.
 */
export class RedisPasskeyChallengeStore implements PasskeyChallengeStore {
  constructor(private readonly redis: Redis) {}

  async save(id: string, challenge: PasskeyChallenge, ttlMs: number): Promise<void> {
    await this.redis.set(key(id), JSON.stringify(challenge), 'PX', ttlMs);
  }

  async take(id: string): Promise<PasskeyChallenge | null> {
    const raw = await this.redis.getdel(key(id));
    return raw === null ? null : (JSON.parse(raw) as PasskeyChallenge);
  }
}

const key = (id: string) => `passkey:challenge:${createHash('sha256').update(id).digest('hex')}`;
