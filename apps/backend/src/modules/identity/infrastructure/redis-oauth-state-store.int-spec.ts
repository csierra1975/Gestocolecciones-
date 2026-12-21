import { connectTestRedis, sleep } from '../../../../test/support/test-redis.js';
import { oauthStateStoreContract } from '../testing/oauth-state-store.contract.js';
import { RedisOAuthStateStore } from './redis-oauth-state-store.js';

const redis = connectTestRedis();

afterAll(() => {
  redis.disconnect();
});

oauthStateStoreContract('redis', () =>
  Promise.resolve({ store: new RedisOAuthStateStore(redis), elapse: sleep }),
);
