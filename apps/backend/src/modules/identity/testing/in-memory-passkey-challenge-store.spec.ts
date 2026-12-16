import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { InMemoryPasskeyChallengeStore } from './in-memory-passkey-challenge-store.js';
import { passkeyChallengeStoreContract } from './passkey-challenge-store.contract.js';

passkeyChallengeStoreContract('in-memory', () => {
  const clock = new FixedClock();
  return Promise.resolve({
    store: new InMemoryPasskeyChallengeStore(clock),
    elapse: (ms) => {
      clock.advance(ms);
      return Promise.resolve();
    },
  });
});
