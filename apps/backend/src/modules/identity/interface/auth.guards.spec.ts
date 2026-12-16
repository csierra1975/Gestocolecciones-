import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  getAuthenticatedUser,
  IS_PUBLIC,
  REQUIRED_ROLES,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { DomainException } from '../../../shared-kernel/interface/http/domain-exception.js';
import { CheckUserRole } from '../application/check-user-role.use-case.js';
import { FakeAccessTokens } from '../testing/fake-access-tokens.js';
import { InMemoryUserRepository } from '../testing/in-memory-user-repository.js';
import { aUser } from '../testing/user.builder.js';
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
  const ADMIN_ID = '00000000-0000-7000-8000-000000000001';
  const USER_ID = '00000000-0000-7000-8000-000000000002';
  let users: InMemoryUserRepository;
  let guard: RolesGuard;

  beforeEach(async () => {
    users = new InMemoryUserRepository();
    await users.save(
      aUser().withId(ADMIN_ID).withEmail('admin@example.com').withRole('admin').build(),
    );
    await users.save(aUser().withId(USER_ID).withEmail('ada@example.com').withRole('user').build());
    guard = new RolesGuard(new Reflector(), new CheckUserRole(users));
  });

  const withUser = (roles: string[], authUser?: { userId: string; role: string }) => {
    const ctx = contextWith({ [REQUIRED_ROLES]: roles });
    if (authUser) (ctx.request as { authUser?: unknown }).authUser = authUser;
    return ctx.context;
  };

  it('no actúa en rutas sin @Roles', async () => {
    expect(await guard.canActivate(contextWith({}).context)).toBe(true);
  });

  it('permite el rol exigido y rechaza los demás con 403', async () => {
    expect(await guard.canActivate(withUser(['admin'], { userId: ADMIN_ID, role: 'admin' }))).toBe(
      true,
    );
    expect(
      await codeOf(() => guard.canActivate(withUser(['admin'], { userId: USER_ID, role: 'user' }))),
    ).toBe('forbidden');
    expect(await codeOf(() => guard.canActivate(withUser(['admin'])))).toBe('forbidden');
  });

  it('no se fía del rol del token: manda el guardado', async () => {
    // El token dice admin, pero la cuenta ya es usuaria normal.
    expect(
      await codeOf(() =>
        guard.canActivate(withUser(['admin'], { userId: USER_ID, role: 'admin' })),
      ),
    ).toBe('forbidden');
  });
});
