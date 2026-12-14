import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { FixedClock } from '../../testing/fixed-clock.js';
import { InMemoryRateLimiter } from '../../testing/in-memory-rate-limiter.js';
import { DomainException } from './domain-exception.js';
import { RATE_LIMIT_RULES, RateLimitGuard, type RateLimitRule } from './rate-limit.js';

function context(rules: RateLimitRule[] | undefined, request: Record<string, unknown>) {
  const handler = () => undefined;
  if (rules) Reflect.defineMetadata(RATE_LIMIT_RULES, rules, handler);
  return {
    getHandler: () => handler,
    getClass: () => Object,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

async function attempt(guard: RateLimitGuard, ctx: ExecutionContext) {
  try {
    return await guard.canActivate(ctx);
  } catch (error) {
    return (error as DomainException).domainError;
  }
}

describe('RateLimitGuard', () => {
  let clock: FixedClock;
  let limiter: InMemoryRateLimiter;

  beforeEach(() => {
    clock = new FixedClock();
    limiter = new InMemoryRateLimiter(clock);
  });

  it('aplica el límite global por IP y responde 429 con el tiempo de espera', async () => {
    const guard = new RateLimitGuard(new Reflector(), limiter, { limit: 2, windowSeconds: 60 });
    const ctx = context(undefined, { ip: '203.0.113.1' });

    expect(await attempt(guard, ctx)).toBe(true);
    expect(await attempt(guard, ctx)).toBe(true);
    expect(await attempt(guard, ctx)).toMatchObject({
      kind: 'too_many_requests',
      retryAfterSeconds: 60,
    });
    expect(await attempt(guard, context(undefined, { ip: '203.0.113.2' }))).toBe(true);
  });

  it('aplica además los límites de la ruta', async () => {
    const guard = new RateLimitGuard(new Reflector(), limiter, { limit: 100, windowSeconds: 60 });
    const ctx = context([{ name: 'login', limit: 1, windowSeconds: 60 }], { ip: '203.0.113.1' });

    expect(await attempt(guard, ctx)).toBe(true);
    expect(await attempt(guard, ctx)).toMatchObject({ kind: 'too_many_requests' });
  });

  it('cuenta por email (sin distinguir mayúsculas) aunque cambie la IP', async () => {
    const guard = new RateLimitGuard(new Reflector(), limiter, { limit: 100, windowSeconds: 60 });
    const rules: RateLimitRule[] = [{ name: 'forgot', by: 'email', limit: 1, windowSeconds: 60 }];

    expect(
      await attempt(guard, context(rules, { ip: '1.1.1.1', body: { email: 'ada@example.com' } })),
    ).toBe(true);
    expect(
      await attempt(guard, context(rules, { ip: '2.2.2.2', body: { email: ' ADA@example.com' } })),
    ).toMatchObject({ kind: 'too_many_requests' });
  });

  it('ignora la regla por email si el cuerpo no trae email', async () => {
    const guard = new RateLimitGuard(new Reflector(), limiter, { limit: 100, windowSeconds: 60 });
    const rules: RateLimitRule[] = [{ name: 'forgot', by: 'email', limit: 0, windowSeconds: 60 }];
    expect(await attempt(guard, context(rules, { ip: '1.1.1.1', body: {} }))).toBe(true);
  });
});
