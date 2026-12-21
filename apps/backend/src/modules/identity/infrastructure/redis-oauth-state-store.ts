import { createHash } from 'node:crypto';
import type { Redis } from 'ioredis';
import type { OAuthStateStore, PendingOAuthFlow } from '../application/ports/oauth-state-store.js';

/**
 * Flujos OAuth pendientes en Redis con caducidad, compartidos entre instancias. `GETDEL` los
 * gasta en una sola operación. La clave es el hash del `state`, no el valor que viaja.
 */
export class RedisOAuthStateStore implements OAuthStateStore {
  constructor(private readonly redis: Redis) {}

  async save(state: string, flow: PendingOAuthFlow, ttlMs: number): Promise<void> {
    await this.redis.set(key(state), JSON.stringify(flow), 'PX', ttlMs);
  }

  async take(state: string): Promise<PendingOAuthFlow | null> {
    const raw = await this.redis.getdel(key(state));
    return raw === null ? null : (JSON.parse(raw) as PendingOAuthFlow);
  }
}

const key = (state: string) => `oauth:state:${createHash('sha256').update(state).digest('hex')}`;
