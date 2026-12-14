import { Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { RedisRateLimiter } from './redis-rate-limiter.js';

/** Un Redis caído: toda operación falla. */
const downRedis = new Proxy(
  {},
  {
    get: () => () => {
      throw new Error('Connection is closed.');
    },
  },
) as unknown as Redis;

describe('RedisRateLimiter sin Redis (fail-open)', () => {
  beforeAll(() => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  it('el rate limiter deja pasar', async () => {
    expect(await new RedisRateLimiter(downRedis).hit('k', 1, 1_000)).toEqual({
      allowed: true,
      retryAfterMs: 0,
    });
  });
});
