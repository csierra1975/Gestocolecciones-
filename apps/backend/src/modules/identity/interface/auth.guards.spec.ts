import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  getAuthenticatedUser,
  IS_PUBLIC,
  REQUIRED_ROLES,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { DomainException } from '../../../shared-kernel/interface/http/domain-exception.js';
import { FakeAccessTokens } from '../testing/fake-access-tokens.js';
import { AccessTokenGuard, RolesGuard } from './auth.guards.js';

function contextWith(metadata: Record<string, unknown>, headers: Record<string, string> = {}) {
  const request = { headers } as Record<string, unknown>;
  const handler = () => undefined;
  for (const [key, value] of Object.entries(metadata)) {
    Reflect.defineMetadata(key, value, handler);
  }
  const context = {
    getHandler: () => handler,
    getClass: () => Object,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { context, request };
}

const codeOf = async (run: () => unknown) => {
  try {
    await run();
    return 'ok';
  } catch (error) {
    return (error as DomainException).domainError.code;
  }
};

describe('AccessTokenGuard', () => {
  const guard = new AccessTokenGuard(new Reflector(), new FakeAccessTokens());

  it('deja pasar las rutas públicas sin token', async () => {
    expect(await guard.canActivate(contextWith({ [IS_PUBLIC]: true }).context)).toBe(true);
  });

  it('pone el usuario del token en la petición', async () => {
    const { context, request } = contextWith({}, { authorization: 'Bearer access.u1.admin' });
    expect(await guard.canActivate(context)).toBe(true);
    expect(getAuthenticatedUser(request as never)).toEqual({ userId: 'u1', role: 'admin' });
  });

  it.each<Record<string, string>>([
    {},
    { authorization: 'Basic abc' },
    { authorization: 'Bearer basura' },
  ])('responde unauthorized sin un Bearer válido (%o)', async (headers) => {
    const { context } = contextWith({}, headers);
    expect(await codeOf(() => guard.canActivate(context))).toBe('unauthorized');
  });
});

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  it('no actúa en rutas sin @Roles', () => {
    expect(guard.canActivate(contextWith({}).context)).toBe(true);
  });

  it('permite el rol exigido y rechaza los demás con 403', async () => {
    const admin = contextWith({ [REQUIRED_ROLES]: ['admin'] });
    (admin.request as { authUser?: unknown }).authUser = { userId: 'u1', role: 'admin' };
    expect(guard.canActivate(admin.context)).toBe(true);

    const user = contextWith({ [REQUIRED_ROLES]: ['admin'] });
    (user.request as { authUser?: unknown }).authUser = { userId: 'u2', role: 'user' };
    expect(await codeOf(() => guard.canActivate(user.context))).toBe('forbidden');

    const anonymous = contextWith({ [REQUIRED_ROLES]: ['admin'] });
    expect(await codeOf(() => guard.canActivate(anonymous.context))).toBe('forbidden');
  });
});
