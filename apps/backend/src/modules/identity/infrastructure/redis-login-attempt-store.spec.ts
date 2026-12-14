import { Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { RedisLoginAttemptStore } from './redis-login-attempt-store.js';

/** Un Redis caído: toda operación falla. */
const downRedis = new Proxy(
  {},
  {
    get: () => () => {
      throw new Error('Connection is closed.');
    },
  },
) as unknown as Redis;

describe('RedisLoginAttemptStore sin Redis (fail-open)', () => {
  beforeAll(() => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  it('no bloquea ni lanza', async () => {
    const store = new RedisLoginAttemptStore(downRedis);
    expect(await store.lockedForMs('k')).toBe(0);
    expect(await store.registerFailure('k', 1_000)).toBe(0);
    await expect(store.lock('k', 1_000)).resolves.toBeUndefined();
    await expect(store.clear('k')).resolves.toBeUndefined();
  });
});
