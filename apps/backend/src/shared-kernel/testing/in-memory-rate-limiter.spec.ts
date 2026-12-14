import { FixedClock } from './fixed-clock.js';
import { InMemoryRateLimiter } from './in-memory-rate-limiter.js';
import { rateLimiterContract } from './rate-limiter.contract.js';

rateLimiterContract('in-memory', () => {
  const clock = new FixedClock();
  return Promise.resolve({
    limiter: new InMemoryRateLimiter(clock),
    elapse: (ms: number) => {
      clock.advance(ms);
      return Promise.resolve();
    },
  });
});
