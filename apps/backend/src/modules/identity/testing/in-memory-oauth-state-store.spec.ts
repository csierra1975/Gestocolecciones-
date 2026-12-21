import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { InMemoryOAuthStateStore } from './in-memory-oauth-state-store.js';
import { oauthStateStoreContract } from './oauth-state-store.contract.js';

oauthStateStoreContract('in-memory', () => {
  const clock = new FixedClock();
  return Promise.resolve({
    store: new InMemoryOAuthStateStore(clock),
    elapse: (ms) => {
      clock.advance(ms);
      return Promise.resolve();
    },
  });
});
