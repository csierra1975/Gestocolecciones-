import { problemDetailsSchema, sessionResponseSchema } from '@gestocolecciones/contracts';
import type { LightMyRequestResponse } from 'fastify';
import { aUser } from '../src/modules/identity/testing/user.builder.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const CORRECT_HORSE = 'caballo correcto pila grapa';

interface Cookie {
  name: string;
  value: string;
  path?: string;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: string;
  expires?: Date;
}

const cookiesOf = (res: LightMyRequestResponse) =>
  Object.fromEntries((res.cookies as Cookie[]).map((cookie) => [cookie.name, cookie]));

describe('Login, refresh y logout (e2e)', () => {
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

  const login = (password = CORRECT_HORSE) =>
    t.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'ada@example.com', password },
      headers: { 'user-agent': 'e2e' },
    });

  const refresh = (refreshToken: string, xsrf: string | undefined, header = xsrf) =>
    t.app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      cookies: { refresh_token: refreshToken, ...(xsrf ? { 'XSRF-TOKEN': xsrf } : {}) },
      headers: header ? { 'x-xsrf-token': header } : {},
    });

  it('el login devuelve el token de acceso y fija las cookies de sesión', async () => {
    const res = await login();

    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const body = sessionResponseSchema.parse(res.json());
    expect(body.user).toMatchObject({ email: 'ada@example.com', role: 'user' });
    expect(JSON.stringify(body)).not.toContain('refresh');

    const cookies = cookiesOf(res);
    expect(cookies['refresh_token']).toMatchObject({
      path: '/api/v1/auth',
      httpOnly: true,
      secure: true,
      sameSite: 'Strict',
    });
    expect(cookies['XSRF-TOKEN']).toMatchObject({ path: '/', secure: true, sameSite: 'Strict' });
    expect(cookies['XSRF-TOKEN']?.httpOnly).toBeFalsy();
  });

  it('el token de acceso abre GET /me y sin él responde 401', async () => {
    const { accessToken } = sessionResponseSchema.parse((await login()).json());

    const me = await t.app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ email: 'ada@example.com', emailVerified: true });

    const anonymous = await t.app.inject({ method: 'GET', url: '/api/v1/me' });
    expect(anonymous.statusCode).toBe(401);
    expect(problemDetailsSchema.parse(anonymous.json()).code).toBe('unauthorized');

    const forged = await t.app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { authorization: `Bearer ${accessToken.slice(0, -4)}AAAA` },
    });
    expect(forged.statusCode).toBe(401);
  });

  it('los errores de login son genéricos', async () => {
    const wrong = await login('otra contraseña larga');
    const unknown = await t.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'nadie@example.com', password: CORRECT_HORSE },
    });

    expect(wrong.statusCode).toBe(401);
    expect(unknown.statusCode).toBe(401);
    expect(wrong.json()).toMatchObject({ code: 'invalid_credentials' });
    expect(unknown.json()).toMatchObject({ code: 'invalid_credentials' });
  });

  it('refresh exige el token anti-CSRF de doble envío', async () => {
    const cookies = cookiesOf(await login());
    const refreshToken = cookies['refresh_token']!.value;

    const missing = await refresh(refreshToken, undefined);
    const mismatch = await refresh(refreshToken, cookies['XSRF-TOKEN']!.value, 'otro-valor');

    expect(missing.statusCode).toBe(403);
    expect(missing.json()).toMatchObject({ code: 'csrf_token_invalid' });
    expect(mismatch.statusCode).toBe(403);
  });

  it('refresh rota el token y detecta su reutilización', async () => {
    const first = cookiesOf(await login());
    const firstToken = first['refresh_token']!.value;

    const rotated = await refresh(firstToken, first['XSRF-TOKEN']!.value);
    expect(rotated.statusCode).toBe(200);
    sessionResponseSchema.parse(rotated.json());
    const second = cookiesOf(rotated);
    expect(second['refresh_token']!.value).not.toBe(firstToken);

    const reused = await refresh(firstToken, first['XSRF-TOKEN']!.value);
    expect(reused.statusCode).toBe(401);
    expect(reused.json()).toMatchObject({ code: 'invalid_refresh_token' });
    expect(cookiesOf(reused)['refresh_token']?.value).toBe('');

    // La familia entera queda revocada: el sucesor legítimo tampoco sirve ya.
    const afterReuse = await refresh(second['refresh_token']!.value, second['XSRF-TOKEN']!.value);
    expect(afterReuse.statusCode).toBe(401);
  });

  it('logout revoca la sesión y borra las cookies', async () => {
    const cookies = cookiesOf(await login());
    const xsrf = cookies['XSRF-TOKEN']!.value;

    const out = await t.app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      cookies: { refresh_token: cookies['refresh_token']!.value, 'XSRF-TOKEN': xsrf },
      headers: { 'x-xsrf-token': xsrf },
    });

    expect(out.statusCode).toBe(204);
    expect(cookiesOf(out)['refresh_token']?.value).toBe('');
    expect((await refresh(cookies['refresh_token']!.value, xsrf)).statusCode).toBe(401);
  });

  it('una cuenta sin verificar no puede iniciar sesión', async () => {
    await t.users.save(
      aUser()
        .withId('00000000-0000-7000-8000-000000000002')
        .withEmail('new@example.com')
        .withPasswordHash(`hashed:${CORRECT_HORSE}`)
        .build(),
    );
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'new@example.com', password: CORRECT_HORSE },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ code: 'email_not_verified' });
  });
});
