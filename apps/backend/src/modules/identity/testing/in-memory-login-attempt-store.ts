import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { LoginAttemptStore } from '../application/ports/login-attempt-store.js';

/** Fake con reloj inyectable del almacén de intentos de login. */
export class InMemoryLoginAttemptStore implements LoginAttemptStore {
  private readonly failures = new Map<string, { count: number; expiresAt: number }>();
  private readonly locks = new Map<string, number>();
  private readonly trusted = new Map<string, number>();

  constructor(private readonly clock: Clock) {}

  lockedForMs(key: string): Promise<number> {
    const until = this.locks.get(key) ?? 0;
    return Promise.resolve(Math.max(0, until - this.now()));
  }

  registerFailure(key: string, windowMs: number): Promise<number> {
    const current = this.failures.get(key);
    const count = current && current.expiresAt > this.now() ? current.count + 1 : 1;
    this.failures.set(key, { count, expiresAt: this.now() + windowMs });
    return Promise.resolve(count);
  }

  lock(key: string, durationMs: number): Promise<void> {
    this.locks.set(key, this.now() + durationMs);
    return Promise.resolve();
  }

  clear(key: string): Promise<void> {
    this.failures.delete(key);
    this.locks.delete(key);
    return Promise.resolve();
  }

  trust(key: string, ttlMs: number): Promise<void> {
    this.trusted.set(key, this.now() + ttlMs);
    return Promise.resolve();
  }

  isTrusted(key: string): Promise<boolean> {
    return Promise.resolve((this.trusted.get(key) ?? 0) > this.now());
  }

  private now(): number {
    return this.clock.now().getTime();
  }
}
