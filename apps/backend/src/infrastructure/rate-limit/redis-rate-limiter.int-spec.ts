import { connectTestRedis, sleep } from '../../../test/support/test-redis.js';
import { rateLimiterContract } from '../../shared-kernel/testing/rate-limiter.contract.js';
import { RedisRateLimiter } from './redis-rate-limiter.js';

const redis = connectTestRedis();

afterAll(() => {
  redis.disconnect();
});

rateLimiterContract('redis', () =>
  Promise.resolve({ limiter: new RedisRateLimiter(redis), elapse: sleep }),
);
