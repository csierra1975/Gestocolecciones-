import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { InMemoryLoginAttemptStore } from './in-memory-login-attempt-store.js';
import { loginAttemptStoreContract } from './login-attempt-store.contract.js';

loginAttemptStoreContract('in-memory', () => {
  const clock = new FixedClock();
  return Promise.resolve({
    store: new InMemoryLoginAttemptStore(clock),
    elapse: (ms: number) => {
      clock.advance(ms);
      return Promise.resolve();
    },
  });
});
