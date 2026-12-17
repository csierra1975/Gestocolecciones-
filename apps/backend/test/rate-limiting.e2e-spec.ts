import { aUser } from '../src/modules/identity/testing/user.builder.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const CORRECT_HORSE = 'caballo correcto pila grapa';

describe('Rate limiting y bloqueo progresivo (e2e)', () => {
  let t: TestApp;

  beforeEach(async () => {
    t = await createTestApp();
    await t.users.save(
      aUser()
        .withId('00000000-0000-7000-8000-000000000001')
        .withEmail('ada@example.com')
        .withPasswordHash(`hashed:${CORRECT_HORSE}`)
        .verified()
        .build(),
    );
  });

  afterEach(async () => {
    await t.close();
  });

  const login = (password: string, ip = '203.0.113.10') =>
    t.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'ada@example.com', password },
      remoteAddress: ip,
    });

  it('bloquea la cuenta desde una IP tras 5 fallos con 429, Retry-After y código login_locked', async () => {
    for (let i = 0; i < 5; i++) {
      expect((await login('otra contraseña larga', '198.51.100.1')).statusCode).toBe(401);
    }

    const locked = await login(CORRECT_HORSE, '198.51.100.1');

    expect(locked.statusCode).toBe(429);
    expect(locked.headers['retry-after']).toBe('60');
    expect(locked.json()).toMatchObject({ code: 'login_locked' });
    // Desde otra IP la cuenta sigue entrando: el bloqueo no deja fuera a su dueña.
    expect((await login(CORRECT_HORSE, '198.51.100.99')).statusCode).toBe(200);

    t.clock.advance(60_000);
    expect((await login(CORRECT_HORSE, '198.51.100.1')).statusCode).toBe(200);
  });

  it('un ataque desde muchas IP bloquea las nuevas, pero no la IP de confianza', async () => {
    expect((await login(CORRECT_HORSE, '203.0.113.20')).statusCode).toBe(200);
    for (let i = 0; i < 20; i++) {
      expect((await login('otra contraseña larga', `198.51.100.${i}`)).statusCode).toBe(401);
    }

    expect((await login(CORRECT_HORSE, '198.51.100.200')).statusCode).toBe(429);
    expect((await login(CORRECT_HORSE, '203.0.113.20')).statusCode).toBe(200);
  });

  it('limita los intentos de login por IP en cada minuto', async () => {
    const statuses = [];
    for (let i = 0; i < 11; i++) {
      statuses.push(
        (
          await t.app.inject({
            method: 'POST',
            url: '/api/v1/auth/login',
            payload: { email: `u${i}@example.com`, password: 'otra contraseña larga' },
            remoteAddress: '203.0.113.50',
          })
        ).statusCode,
      );
    }
    expect(statuses.slice(0, 10).every((status) => status === 401)).toBe(true);
    expect(statuses[10]).toBe(429);
  });

  it('limita las peticiones de reset por email aunque cambie la IP', async () => {
    const forgot = (ip: string) =>
      t.app.inject({
        method: 'POST',
        url: '/api/v1/auth/password/forgot',
        payload: { email: 'Ada@example.com' },
        remoteAddress: ip,
      });

    for (let i = 0; i < 3; i++) {
      expect((await forgot(`192.0.2.${i}`)).statusCode).toBe(202);
    }
    const blocked = await forgot('192.0.2.200');

    expect(blocked.statusCode).toBe(429);
    expect(blocked.json()).toMatchObject({ code: 'too_many_requests' });
  });
});
