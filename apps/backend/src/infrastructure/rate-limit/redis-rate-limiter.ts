import { Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type {
  RateLimitDecision,
  RateLimiter,
} from '../../shared-kernel/application/ports/rate-limiter.js';

const PREFIX = 'ratelimit:';

/**
 * Ventana fija en Redis: INCR y caducidad en la primera petición (PEXPIRE NX, Redis 7+),
 * todo en una transacción. Si Redis no responde se deja pasar la petición (fail-open) y se
 * registra un aviso: la disponibilidad pesa más que el límite en ese caso.
 */
export class RedisRateLimiter implements RateLimiter {
  private readonly logger = new Logger(RedisRateLimiter.name);

  constructor(private readonly redis: Redis) {}

  async hit(key: string, limit: number, windowMs: number): Promise<RateLimitDecision> {
    const redisKey = `${PREFIX}${key}`;
    try {
      const results = await this.redis
        .multi()
        .incr(redisKey)
        .pexpire(redisKey, windowMs, 'NX')
        .pttl(redisKey)
        .exec();
      const count = Number(results?.[0]?.[1] ?? 0);
      const ttl = Number(results?.[2]?.[1] ?? windowMs);
      const allowed = count <= limit;
      return { allowed, retryAfterMs: allowed ? 0 : Math.max(ttl, 0) };
    } catch (error) {
      this.logger.warn(`Rate limit sin Redis (${error instanceof Error ? error.name : 'error'})`);
      return { allowed: true, retryAfterMs: 0 };
    }
  }
}
