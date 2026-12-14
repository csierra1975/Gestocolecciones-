import { connectTestRedis, sleep } from '../../../../test/support/test-redis.js';
import { loginAttemptStoreContract } from '../testing/login-attempt-store.contract.js';
import { RedisLoginAttemptStore } from './redis-login-attempt-store.js';

const redis = connectTestRedis();

afterAll(() => {
  redis.disconnect();
});

loginAttemptStoreContract('redis', () =>
  Promise.resolve({ store: new RedisLoginAttemptStore(redis), elapse: sleep }),
);
