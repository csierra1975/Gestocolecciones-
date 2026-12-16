import { connectTestRedis, sleep } from '../../../../test/support/test-redis.js';
import { passkeyChallengeStoreContract } from '../testing/passkey-challenge-store.contract.js';
import { RedisPasskeyChallengeStore } from './redis-passkey-challenge-store.js';

const redis = connectTestRedis();

afterAll(() => {
  redis.disconnect();
});

passkeyChallengeStoreContract('redis', () =>
  Promise.resolve({ store: new RedisPasskeyChallengeStore(redis), elapse: sleep }),
);
