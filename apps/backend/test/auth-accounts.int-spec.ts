import { sessionResponseSchema, type SessionResponse } from '@gestocolecciones/contracts';
import type { Redis } from 'ioredis';
import request, { type Response } from 'supertest';
import { connectTestDatabase, type TestDatabase } from './support/test-database.js';
import { connectTestRedis } from './support/test-redis.js';
import { createIntegrationApp, type IntegrationApp } from './support/integration-app.js';

/**
 * Cuentas de punta a punta por HTTP (Supertest) con PostgreSQL, Redis y Argon2id reales:
 * registro, verificación, sesión, rotación y reutilización del refresh, caducidades,
 * restablecimiento de contraseña y cierre de sesión.
 */
const EMAIL = 'ada@example.com';
const PASSPHRASE = 'caballo correcto pila grapa';
const NEW_PASSPHRASE = 'otra frase bastante larga';
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Cookies de sesión que fija la API (refresh HttpOnly y token anti-CSRF). */
interface SessionCookies {
  refresh: string;
  xsrf: string;
}

function sessionCookies(res: Response): SessionCookies {
  const raw = [res.headers['set-cookie'] ?? []].flat();
  const value = (name: string) => {
    const cookie = raw.find((line) => line.startsWith(`${name}=`));
    if (!cookie) throw new Error(`Falta la cookie ${name}`);
    return cookie.slice(name.length + 1).split(';')[0] ?? '';
  };
  return { refresh: value('refresh_token'), xsrf: value('XSRF-TOKEN') };
}

describe('Cuentas: API completa con PostgreSQL y Redis (integración)', () => {
  let t: IntegrationApp;
  let database: TestDatabase;
  let redis: Redis;
  const api = () => request(t.app.getHttpServer());

  beforeAll(() => {
    database = connectTestDatabase();
    redis = connectTestRedis();
  });

  beforeEach(async () => {
    await database.truncate();
    await redis.flushdb();
    t = await createIntegrationApp();
  });

  afterEach(async () => {
    await t.close();
  });

  afterAll(async () => {
    await database.close();
    redis.disconnect();
  });

  const register = () =>
    api()
      .post('/api/v1/auth/register')
      .send({ email: EMAIL, password: PASSPHRASE, locale: 'es' })
      .expect(202);

  const verify = async () => {
    const token = t.mailer.lastToken(EMAIL, 'email_verification');
    await api().post('/api/v1/auth/verify-email').send({ token }).expect(204);
  };

  const logIn = async (password = PASSPHRASE) => {
    const res = await api().post('/api/v1/auth/login').send({ email: EMAIL, password }).expect(200);
    return { session: sessionResponseSchema.parse(res.body), cookies: sessionCookies(res) };
  };

  const refresh = (cookies: SessionCookies) =>
    api()
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`refresh_token=${cookies.refresh}`, `XSRF-TOKEN=${cookies.xsrf}`])
      .set('X-XSRF-TOKEN', cookies.xsrf);

  const me = (session: SessionResponse) =>
    api().get('/api/v1/me').set('Authorization', `Bearer ${session.accessToken}`);

  it('registro, verificación, login y GET /me', async () => {
    await register();

    const notVerified = await api()
      .post('/api/v1/auth/login')
      .send({ email: EMAIL, password: PASSPHRASE });
    expect(notVerified.status).toBe(403);
    expect(notVerified.body).toMatchObject({ code: 'email_not_verified' });

    await verify();
    const { session } = await logIn();
    const res = await me(session).expect(200);

    expect(res.body).toMatchObject({ email: EMAIL, emailVerified: true, role: 'user' });
    const { rows } = await database.pool.query<{ password_hash: string }>(
      'select password_hash from users where email = $1',
      [EMAIL],
    );
    expect(rows[0]?.password_hash).toMatch(/^\$argon2id\$/);
  });

  it('el refresh rota el token y reutilizar uno ya rotado revoca toda la familia', async () => {
    await register();
    await verify();
    const { cookies: first } = await logIn();

    const rotated = await refresh(first).expect(200);
    const second = sessionCookies(rotated);
    expect(second.refresh).not.toBe(first.refresh);

    // Alguien presenta el token viejo: es una reutilización.
    const reuse = await refresh(first).expect(401);
    expect(reuse.body).toMatchObject({ code: 'invalid_refresh_token' });

    // El sucesor legítimo también ha quedado revocado.
    await refresh(second).expect(401);
    const { rows } = await database.pool.query<{ revoked_reason: string | null }>(
      'select revoked_reason from refresh_tokens order by created_at',
    );
    expect(rows.map((row) => row.revoked_reason)).toEqual(['rotated', 'reuse_detected']);
  });

  it('el refresh exige el token anti-CSRF', async () => {
    await register();
    await verify();
    const { cookies } = await logIn();

    await api()
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`refresh_token=${cookies.refresh}`, `XSRF-TOKEN=${cookies.xsrf}`])
      .expect(403);
  });

  it('un token de acceso caducado no abre /me, pero el refresh renueva la sesión', async () => {
    await register();
    await verify();
    // Emitido hace 16 minutos: con una vida de 15 ya ha caducado.
    t.clock.advance(-16 * MINUTE);
    const { session, cookies } = await logIn();
    t.clock.advance(16 * MINUTE);

    await me(session).expect(401);
    const renewed = sessionResponseSchema.parse((await refresh(cookies).expect(200)).body);
    await me(renewed).expect(200);
  });

  it('un refresh token caducado ya no renueva', async () => {
    await register();
    await verify();
    const { cookies } = await logIn();

    t.clock.advance(31 * DAY);

    await refresh(cookies).expect(401);
  });

  it('el enlace de verificación caduca a las 24 horas', async () => {
    await register();
    const token = t.mailer.lastToken(EMAIL, 'email_verification');

    t.clock.advance(DAY + MINUTE);

    const res = await api().post('/api/v1/auth/verify-email').send({ token }).expect(400);
    expect(res.body).toMatchObject({ code: 'invalid_token' });
  });

  it('restablecer la contraseña cierra las sesiones abiertas y el enlace es de un solo uso', async () => {
    await register();
    await verify();
    const { cookies } = await logIn();

    await api().post('/api/v1/auth/password/forgot').send({ email: EMAIL }).expect(202);
    const token = t.mailer.lastToken(EMAIL, 'password_reset');
    await api()
      .post('/api/v1/auth/password/reset')
      .send({ token, password: NEW_PASSPHRASE })
      .expect(204);

    await refresh(cookies).expect(401);
    await api().post('/api/v1/auth/login').send({ email: EMAIL, password: PASSPHRASE }).expect(401);
    await logIn(NEW_PASSPHRASE);
    await api()
      .post('/api/v1/auth/password/reset')
      .send({ token, password: 'una tercera frase larga' })
      .expect(400);
  });

  it('el enlace de restablecimiento caduca a los 30 minutos', async () => {
    await register();
    await verify();
    await api().post('/api/v1/auth/password/forgot').send({ email: EMAIL }).expect(202);
    const token = t.mailer.lastToken(EMAIL, 'password_reset');

    t.clock.advance(31 * MINUTE);

    await api()
      .post('/api/v1/auth/password/reset')
      .send({ token, password: NEW_PASSPHRASE })
      .expect(400);
  });

  it('el logout revoca el refresh y borra las cookies', async () => {
    await register();
    await verify();
    const { cookies } = await logIn();

    const res = await api()
      .post('/api/v1/auth/logout')
      .set('Cookie', [`refresh_token=${cookies.refresh}`, `XSRF-TOKEN=${cookies.xsrf}`])
      .set('X-XSRF-TOKEN', cookies.xsrf)
      .expect(204);

    expect([res.headers['set-cookie']].flat().join(';')).toMatch(/refresh_token=;/);
    await refresh(cookies).expect(401);
  });

  it('cinco contraseñas incorrectas bloquean la cuenta (Redis real)', async () => {
    await register();
    await verify();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await api()
        .post('/api/v1/auth/login')
        .send({ email: EMAIL, password: 'no es la buena frase' })
        .expect(401);
    }

    const locked = await api()
      .post('/api/v1/auth/login')
      .send({ email: EMAIL, password: PASSPHRASE })
      .expect(429);
    expect(locked.body).toMatchObject({ code: 'login_locked' });
    expect(Number(locked.headers['retry-after'])).toBeGreaterThan(0);
  });
});
