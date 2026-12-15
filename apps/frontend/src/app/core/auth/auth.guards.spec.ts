import { TestBed } from '@angular/core/testing';
import {
  provideRouter,
  Router,
  type ActivatedRouteSnapshot,
  type RouterStateSnapshot,
  type UrlTree,
} from '@angular/router';
import { of, throwError } from 'rxjs';
import { adminGuard, authGuard, guestGuard, moderatorGuard } from './auth.guards';
import { SESSION_REFRESHER } from './session-refresher';
import { aSession } from './session.testing';
import { SessionStore } from './session.store';

const route = {} as ActivatedRouteSnapshot;
const state = (url: string) => ({ url }) as RouterStateSnapshot;

describe('guards de autenticación', () => {
  const refresh = vi.fn();

  beforeEach(() => {
    refresh.mockReset();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: SESSION_REFRESHER, useValue: { refresh } }],
    });
    // Sin cookie de sesión en jsdom salvo que el test la ponga.
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });

  const runAuthGuard = (url: string) =>
    TestBed.runInInjectionContext(() => authGuard(route, state(url))) as Promise<boolean | UrlTree>;
  const runGuestGuard = () =>
    TestBed.runInInjectionContext(() => guestGuard(route, state('/auth/login'))) as Promise<
      boolean | UrlTree
    >;
  const serialize = (result: boolean | UrlTree) =>
    typeof result === 'boolean' ? result : TestBed.inject(Router).serializeUrl(result);

  it('sin sesión ni cookie manda al login con la URL de vuelta, sin pedir renovación', async () => {
    const result = await runAuthGuard('/account');

    expect(serialize(result)).toBe('/auth/login?returnUrl=%2Faccount');
    expect(refresh).not.toHaveBeenCalled();
    expect(TestBed.inject(SessionStore).status()).toBe('anonymous');
  });

  it('con la cookie de sesión restaura la sesión y deja pasar', async () => {
    document.cookie = 'XSRF-TOKEN=abc; path=/';
    refresh.mockReturnValue(of(aSession()));

    await expect(runAuthGuard('/account')).resolves.toBe(true);
    expect(refresh).toHaveBeenCalledOnce();
    expect(TestBed.inject(SessionStore).email()).toBe('ada@example.com');
  });

  it('si la cookie ya no sirve, trata la sesión como cerrada', async () => {
    document.cookie = 'XSRF-TOKEN=abc; path=/';
    refresh.mockReturnValue(throwError(() => new Error('401')));

    expect(serialize(await runAuthGuard('/account'))).toContain('/auth/login');
    expect(TestBed.inject(SessionStore).status()).toBe('anonymous');
  });

  it('con sesión abierta, las pantallas de invitado redirigen al inicio', async () => {
    TestBed.inject(SessionStore).start(aSession());

    expect(serialize(await runGuestGuard())).toBe('/');
  });

  it('sin sesión, las pantallas de invitado se muestran', async () => {
    await expect(runGuestGuard()).resolves.toBe(true);
  });

  describe('moderatorGuard', () => {
    const run = (url: string) =>
      TestBed.runInInjectionContext(() => moderatorGuard(route, state(url))) as Promise<
        boolean | UrlTree
      >;
    const as = (role: 'user' | 'moderator' | 'admin') =>
      TestBed.inject(SessionStore).start(aSession({ user: { ...aSession().user, role } }));

    it('sin sesión manda al login', async () => {
      expect(serialize(await run('/moderation'))).toBe('/auth/login?returnUrl=%2Fmoderation');
    });

    it('una persona normal vuelve al inicio', async () => {
      as('user');
      expect(serialize(await run('/moderation'))).toBe('/');
    });

    it('moderación y administración pasan', async () => {
      as('moderator');
      await expect(run('/moderation')).resolves.toBe(true);
      as('admin');
      await expect(run('/moderation')).resolves.toBe(true);
    });
  });

  describe('adminGuard', () => {
    const run = (url: string) =>
      TestBed.runInInjectionContext(() => adminGuard(route, state(url))) as Promise<
        boolean | UrlTree
      >;
    const as = (role: 'user' | 'moderator' | 'admin') =>
      TestBed.inject(SessionStore).start(aSession({ user: { ...aSession().user, role } }));

    it('sin sesión manda al login', async () => {
      expect(serialize(await run('/news/sources'))).toBe('/auth/login?returnUrl=%2Fnews%2Fsources');
    });

    it('moderación y personas normales vuelven al inicio', async () => {
      as('moderator');
      expect(serialize(await run('/news/sources'))).toBe('/');
      as('user');
      expect(serialize(await run('/news/sources'))).toBe('/');
    });

    it('administración pasa', async () => {
      as('admin');
      await expect(run('/news/sources')).resolves.toBe(true);
    });
  });
});
