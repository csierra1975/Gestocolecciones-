import type { Clock } from '../application/ports/clock.js';
import type { RateLimitDecision, RateLimiter } from '../application/ports/rate-limiter.js';

/** Rate limiter en memoria con reloj inyectable, para tests. */
export class InMemoryRateLimiter implements RateLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly clock: Clock) {}

  hit(key: string, limit: number, windowMs: number): Promise<RateLimitDecision> {
    const now = this.clock.now().getTime();
    let window = this.windows.get(key);
    if (!window || window.resetAt <= now) {
      window = { count: 0, resetAt: now + windowMs };
      this.windows.set(key, window);
    }
    window.count += 1;
    const allowed = window.count <= limit;
    return Promise.resolve({ allowed, retryAfterMs: allowed ? 0 : window.resetAt - now });
  }

  reset(): void {
    this.windows.clear();
  }
}
