import {
  identityFixture,
  REFRESH_TTL_MS,
  type IdentityFixture,
} from '../testing/identity-fixture.js';
import { aUser } from '../testing/user.builder.js';
import { GetCurrentUser } from './get-current-user.use-case.js';
import { LogIn } from './log-in.use-case.js';
import { LogOut } from './log-out.use-case.js';
import { RefreshUserSession } from './refresh-session.use-case.js';

const CORRECT_HORSE = 'caballo correcto pila grapa';
const client = { userAgent: 'Firefox', ip: '203.0.113.7' };

describe('sesiones', () => {
  let f: IdentityFixture;
  let logIn: LogIn;
  let refresh: RefreshUserSession;
  let logOut: LogOut;

  beforeEach(async () => {
    f = identityFixture();
    logIn = new LogIn(f.users, f.hasher, f.sessionIssuer, f.loginThrottle, f.mfaChallenges);
    refresh = new RefreshUserSession(f.sessions, f.users, f.generator, f.sessionIssuer, f.clock);
    logOut = new LogOut(f.sessions, f.generator, f.clock);
    await f.users.save(
      aUser()
        .withId('u1')
        .withEmail('ada@example.com')
        .withPasswordHash(`hashed:${CORRECT_HORSE}`)
        .verified()
        .build(),
    );
  });

  const login = async () => {
    const result = await logIn.execute({
      email: 'ada@example.com',
      password: CORRECT_HORSE,
      client,
    });
    if (!result.ok) throw new Error(result.error.code);
    if (result.value.kind !== 'session') throw new Error('mfa_required');
    return result.value.tokens;
  };

  describe('LogIn', () => {
    it('emite token de acceso y refresh token, y guarda solo el hash', async () => {
      const tokens = await login();

      expect(tokens.accessToken).toBe('access.u1.user');
      expect(tokens.accessTokenExpiresAt).toEqual(new Date(f.clock.now().getTime() + 900_000));
      expect(tokens.refreshToken).toBe('token-1');
      expect(tokens.refreshTokenExpiresAt).toEqual(
        new Date(f.clock.now().getTime() + REFRESH_TTL_MS),
      );
      expect(tokens.user).toEqual({
        id: 'u1',
        email: 'ada@example.com',
        role: 'user',
        locale: 'es',
        emailVerified: true,
      });
      expect(f.sessions.all()[0]?.toSnapshot()).toMatchObject({
        tokenHash: 'hash(token-1)',
        userAgent: 'Firefox',
        ip: '203.0.113.7',
      });
    });

    it.each([
      ['contraseña incorrecta', 'ada@example.com', 'otra contraseña larga'],
      ['email inexistente', 'nadie@example.com', CORRECT_HORSE],
      ['email mal formado', 'no-es-email', CORRECT_HORSE],
    ])('responde invalid_credentials con %s', async (_, email, password) => {
      const result = await logIn.execute({ email, password, client });
      expect(!result.ok && result.error.code).toBe('invalid_credentials');
      expect(f.sessions.all()).toHaveLength(0);
    });

    it('verifica contra un hash señuelo si el email no existe, para igualar tiempos', async () => {
      const verify = vi.spyOn(f.hasher, 'verify');
      await logIn.execute({ email: 'nadie@example.com', password: CORRECT_HORSE, client });
      await logIn.execute({ email: 'otro@example.com', password: CORRECT_HORSE, client });
      expect(verify).toHaveBeenCalledTimes(2);
    });

    it('una cuenta desactivada recibe el mismo error genérico', async () => {
      await f.users.save(
        aUser()
          .withId('u2')
          .withEmail('off@example.com')
          .withPasswordHash(`hashed:${CORRECT_HORSE}`)
          .withStatus('disabled')
          .verified()
          .build(),
      );
      const result = await logIn.execute({
        email: 'off@example.com',
        password: CORRECT_HORSE,
        client,
      });
      expect(!result.ok && result.error.code).toBe('invalid_credentials');
    });

    it('con la contraseña correcta pero sin verificar, pide verificar el email', async () => {
      await f.users.save(
        aUser()
          .withId('u3')
          .withEmail('new@example.com')
          .withPasswordHash(`hashed:${CORRECT_HORSE}`)
          .build(),
      );
      const result = await logIn.execute({
        email: 'new@example.com',
        password: CORRECT_HORSE,
        client,
      });
      expect(!result.ok && result.error).toMatchObject({
        kind: 'forbidden',
        code: 'email_not_verified',
      });
    });
  });

  describe('bloqueo progresivo', () => {
    const fail = (email = 'ada@example.com', ip = client.ip) =>
      logIn.execute({ email, password: 'otra contraseña larga', client: { ...client, ip } });

    it('bloquea la cuenta 1 minuto al quinto fallo, sin comprobar la contraseña', async () => {
      for (let i = 0; i < 5; i++) await fail();
      const verify = vi.spyOn(f.hasher, 'verify');

      const locked = await logIn.execute({
        email: 'ada@example.com',
        password: CORRECT_HORSE,
        client,
      });

      expect(!locked.ok && locked.error).toMatchObject({
        kind: 'too_many_requests',
        code: 'login_locked',
        retryAfterSeconds: 60,
      });
      expect(verify).not.toHaveBeenCalled();

      f.clock.advance(60_000);
      expect(
        (await logIn.execute({ email: 'ada@example.com', password: CORRECT_HORSE, client })).ok,
      ).toBe(true);
    });

    it('cada fallo durante el bloqueo progresivo dobla la espera', async () => {
      for (let i = 0; i < 5; i++) await fail();
      f.clock.advance(60_000);
      await fail();

      const locked = await fail();

      expect(!locked.ok && locked.error).toMatchObject({ retryAfterSeconds: 120 });
    });

    it('bloquea igual un email sin cuenta, para no revelar cuáles existen', async () => {
      for (let i = 0; i < 5; i++) await fail('nadie@example.com');
      const locked = await fail('nadie@example.com');
      expect(!locked.ok && locked.error.code).toBe('login_locked');
    });

    it('un acierto reinicia el contador de la cuenta', async () => {
      for (let i = 0; i < 4; i++) await fail();
      await login();
      for (let i = 0; i < 4; i++) await fail();
      expect(
        (await logIn.execute({ email: 'ada@example.com', password: CORRECT_HORSE, client })).ok,
      ).toBe(true);
    });

    it('cinco fallos desde una IP no bloquean la cuenta desde otra IP', async () => {
      for (let i = 0; i < 5; i++) await fail('ada@example.com', '198.51.100.9');

      const fromAttacker = await fail('ada@example.com', '198.51.100.9');
      expect(!fromAttacker.ok && fromAttacker.error.code).toBe('login_locked');
      expect(
        (await logIn.execute({ email: 'ada@example.com', password: CORRECT_HORSE, client })).ok,
      ).toBe(true);
    });

    it('un ataque repartido entre muchas IP bloquea las nuevas, no las de confianza', async () => {
      await login();
      for (let i = 0; i < 20; i++) await fail('ada@example.com', `198.51.100.${i}`);

      const fromNewIp = await logIn.execute({
        email: 'ada@example.com',
        password: CORRECT_HORSE,
        client: { ...client, ip: '198.51.100.200' },
      });
      expect(!fromNewIp.ok && fromNewIp.error.code).toBe('login_locked');
      expect(
        (await logIn.execute({ email: 'ada@example.com', password: CORRECT_HORSE, client })).ok,
      ).toBe(true);
    });

    it('bloquea la IP tras muchos fallos contra cuentas distintas', async () => {
      for (let i = 0; i < 20; i++) await fail(`user${i}@example.com`, '198.51.100.9');

      const fromIp = await logIn.execute({
        email: 'ada@example.com',
        password: CORRECT_HORSE,
        client: { ...client, ip: '198.51.100.9' },
      });

      expect(!fromIp.ok && fromIp.error.code).toBe('login_locked');
      expect(
        (await logIn.execute({ email: 'ada@example.com', password: CORRECT_HORSE, client })).ok,
      ).toBe(true);
    });
  });

  describe('RefreshUserSession', () => {
    it('rota el refresh token: el nuevo funciona y el anterior queda revocado', async () => {
      const first = await login();
      f.clock.advance(60_000);

      const rotated = await refresh.execute({ refreshToken: first.refreshToken, client });

      expect(rotated.ok && rotated.value.refreshToken).toBe('token-2');
      const [old, current] = f.sessions.all();
      expect(old?.revokedReason).toBe('rotated');
      expect(current?.familyId).toBe(old?.familyId);
      expect((await refresh.execute({ refreshToken: 'token-2', client })).ok).toBe(true);
    });

    it('detecta la reutilización de un token rotado y revoca toda la familia', async () => {
      const first = await login();
      await refresh.execute({ refreshToken: first.refreshToken, client });

      const reused = await refresh.execute({ refreshToken: first.refreshToken, client });

      expect(!reused.ok && reused.error.code).toBe('invalid_refresh_token');
      expect(f.sessions.all().map((s) => s.revokedReason)).toEqual(['rotated', 'reuse_detected']);
      // El sucesor legítimo también deja de servir.
      expect((await refresh.execute({ refreshToken: 'token-2', client })).ok).toBe(false);
    });

    it('dos renovaciones simultáneas con el mismo token: una gana y la otra revoca la familia', async () => {
      const first = await login();

      const results = await Promise.all([
        refresh.execute({ refreshToken: first.refreshToken, client }),
        refresh.execute({ refreshToken: first.refreshToken, client }),
      ]);

      expect(results.filter((r) => r.ok)).toHaveLength(1);
      // Ningún sucesor queda vivo: la carrera cuenta como reutilización.
      expect(f.sessions.all().filter((s) => s.isActive(f.clock.now()))).toHaveLength(0);
    });

    it('rechaza un refresh token caducado', async () => {
      const first = await login();
      f.clock.advance(REFRESH_TTL_MS);

      const result = await refresh.execute({ refreshToken: first.refreshToken, client });

      expect(!result.ok && result.error.code).toBe('invalid_refresh_token');
    });

    it('rechaza un refresh token desconocido', async () => {
      const result = await refresh.execute({ refreshToken: 'inventado', client });
      expect(!result.ok && result.error.kind).toBe('unauthorized');
    });

    it('cierra la familia si la cuenta se ha desactivado', async () => {
      const first = await login();
      const user = await f.users.findById('u1');
      await f.users.save(
        aUser().withId('u1').withEmail('ada@example.com').withStatus('disabled').build(),
      );
      expect(user).not.toBeNull();

      const result = await refresh.execute({ refreshToken: first.refreshToken, client });

      expect(result.ok).toBe(false);
      expect(f.sessions.all()[0]?.revokedReason).toBe('account_unavailable');
    });
  });

  describe('LogOut', () => {
    it('revoca la familia de la sesión actual', async () => {
      const first = await login();
      await refresh.execute({ refreshToken: first.refreshToken, client });

      await logOut.execute({ refreshToken: 'token-2' });

      expect(f.sessions.all().every((s) => !s.isActive(f.clock.now()))).toBe(true);
      expect((await refresh.execute({ refreshToken: 'token-2', client })).ok).toBe(false);
    });

    it('es idempotente sin cookie o con un token desconocido', async () => {
      await expect(logOut.execute({ refreshToken: undefined })).resolves.toBeUndefined();
      await expect(logOut.execute({ refreshToken: 'inventado' })).resolves.toBeUndefined();
    });
  });

  describe('GetCurrentUser', () => {
    it('devuelve los datos de la cuenta o NotFound', async () => {
      const current = new GetCurrentUser(f.users);
      const found = await current.execute({ userId: 'u1' });
      expect(found.ok && found.value.email).toBe('ada@example.com');
      const missing = await current.execute({ userId: 'nadie' });
      expect(!missing.ok && missing.error.code).toBe('user_not_found');
    });
  });
});
