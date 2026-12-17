import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { FixedClock } from '../../testing/fixed-clock.js';
import { InMemoryRateLimiter } from '../../testing/in-memory-rate-limiter.js';
import { DomainException } from './domain-exception.js';
import { of } from 'rxjs';
import { setAuthenticatedUser } from './auth-context.js';
import {
  RATE_LIMIT_RULES,
  RateLimitGuard,
  UserRateLimitInterceptor,
  type RateLimitRule,
} from './rate-limit.js';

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

describe('UserRateLimitInterceptor', () => {
  let limiter: InMemoryRateLimiter;
  const next = { handle: () => of('ok') };
  const rules: RateLimitRule[] = [{ name: 'upload', by: 'user', limit: 1, windowSeconds: 60 }];

  const requestOf = (userId: string | null, ip: string) => {
    const request = { ip } as unknown as Parameters<typeof setAuthenticatedUser>[0];
    if (userId) setAuthenticatedUser(request, { userId, role: 'user' });
    return request as unknown as Record<string, unknown>;
  };

  async function intercept(interceptor: UserRateLimitInterceptor, ctx: ExecutionContext) {
    try {
      await interceptor.intercept(ctx, next);
      return true;
    } catch (error) {
      return (error as DomainException).domainError;
    }
  }

  beforeEach(() => {
    limiter = new InMemoryRateLimiter(new FixedClock());
  });

  it('cuenta por persona aunque cambie de IP, y cada persona tiene su cupo', async () => {
    const interceptor = new UserRateLimitInterceptor(new Reflector(), limiter);

    expect(await intercept(interceptor, context(rules, requestOf('ada', '1.1.1.1')))).toBe(true);
    expect(await intercept(interceptor, context(rules, requestOf('ada', '2.2.2.2')))).toMatchObject(
      { kind: 'too_many_requests' },
    );
    expect(await intercept(interceptor, context(rules, requestOf('bob', '1.1.1.1')))).toBe(true);
  });

  it('no aplica sin sesión, y el guard no cuenta las reglas por persona', async () => {
    const interceptor = new UserRateLimitInterceptor(new Reflector(), limiter);
    const guard = new RateLimitGuard(new Reflector(), limiter, { limit: 100, windowSeconds: 60 });
    const anonymous = context(rules, requestOf(null, '1.1.1.1'));

    expect(await intercept(interceptor, anonymous)).toBe(true);
    expect(await intercept(interceptor, anonymous)).toBe(true);
    expect(await attempt(guard, context(rules, requestOf('ada', '1.1.1.1')))).toBe(true);
    expect(await intercept(interceptor, context(rules, requestOf('ada', '1.1.1.1')))).toBe(true);
  });
});
