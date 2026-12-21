import {
  loginResponseSchema,
  oauthIdentityListSchema,
  oauthStartResponseSchema,
  sessionResponseSchema,
} from '@gestocolecciones/contracts';
import type { OAuthProfile } from '../src/modules/identity/application/ports/oauth-provider.js';
import { aUser } from '../src/modules/identity/testing/user.builder.js';
import { signInAs, TEST_PASSPHRASE } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const ADA = { id: '00000000-0000-7000-8000-000000000001', email: 'ada@example.com' };
const BEA = { id: '00000000-0000-7000-8000-000000000002', email: 'bea@example.com' };
// La contraseña con la que `signInAs` crea las cuentas.
const CONFIRM = { password: TEST_PASSPHRASE };
const GOOGLE_ADA: OAuthProfile = { subject: 'g-ada', email: 'ada@gmail.com', emailVerified: true };

type Cookie = { name: string; value: string; httpOnly?: boolean; sameSite?: string; path?: string };

describe('Login social con Google (e2e)', () => {
  let t: TestApp;

  beforeEach(async () => {
    t = await createTestApp();
  });

  afterEach(async () => {
    await t.close();
  });

  /** Ida (login o vinculación), la persona elige cuenta en Google y vuelta a la API. */
  async function roundTrip(
    profile: OAuthProfile,
    start = () =>
      t.app.inject({ method: 'POST', url: '/api/v1/auth/oauth/google/start', payload: {} }),
    cookieOverride?: string,
  ) {
    const started = await start();
    expect(started.statusCode).toBe(200);
    oauthStartResponseSchema.parse(started.json());
    const binding = (started.cookies as Cookie[]).find((cookie) => cookie.name === 'oauth_binding');
    expect(binding).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/api/v1/auth/oauth' });
    const state = t.google.lastState();
    const code = t.google.approve(state, profile);
    const back = await t.app.inject({
      method: 'GET',
      url: `/api/v1/auth/oauth/google/callback?state=${encodeURIComponent(state)}&code=${code}`,
      cookies: { oauth_binding: cookieOverride ?? binding?.value ?? '' },
    });
    expect(back.statusCode).toBe(302);
    const location = new URL(String(back.headers.location));
    expect(location.origin + location.pathname).toBe('http://localhost:4200/auth/oauth');
    return Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
  }

  const complete = (ticket: string) =>
    t.app.inject({ method: 'POST', url: '/api/v1/auth/oauth/complete', payload: { ticket } });

  it('anuncia los proveedores configurados', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/v1/auth/oauth/providers' });

    expect(res.json()).toEqual({ providers: ['google'] });
  });

  it('crea la cuenta con Google y entra canjeando el ticket una sola vez', async () => {
    const result = await roundTrip(GOOGLE_ADA);
    expect(Object.keys(result)).toEqual(['ticket']);

    const login = await complete(result.ticket ?? '');
    expect(login.statusCode).toBe(200);
    const session = sessionResponseSchema.parse(login.json());
    expect(session.user).toMatchObject({ email: 'ada@gmail.com', emailVerified: true });
    expect((login.cookies as Cookie[]).map((cookie) => cookie.name)).toContain('refresh_token');

    const replay = await complete(result.ticket ?? '');
    expect(replay.statusCode).toBe(401);
    expect(replay.json()).toMatchObject({ code: 'oauth_ticket_invalid' });
  });

  it('la vuelta sin la cookie del navegador que empezó no entra', async () => {
    expect(await roundTrip(GOOGLE_ADA, undefined, 'otra')).toEqual({
      error: 'oauth_failed',
      intent: 'login',
    });
  });

  it('no se queda con una cuenta existente del mismo email', async () => {
    await t.users.save(aUser().withEmail('ada@gmail.com').verified().build());

    expect(await roundTrip(GOOGLE_ADA)).toEqual({
      error: 'oauth_account_exists',
      intent: 'login',
    });
  });

  it('con Google ya vinculado a una cuenta, entrar con Google abre esa cuenta', async () => {
    const ada = await signInAs(t, ADA);
    await roundTrip(GOOGLE_ADA, () =>
      t.app.inject({
        method: 'POST',
        url: '/api/v1/me/oauth/google/link',
        headers: ada,
        payload: CONFIRM,
      }),
    );

    const result = await roundTrip(GOOGLE_ADA);
    const login = loginResponseSchema.parse((await complete(result.ticket ?? '')).json());

    expect('user' in login && login.user.id).toBe(ADA.id);
  });

  it('vincula, lista y desvincula Google desde la cuenta; nadie más lo toca', async () => {
    const ada = await signInAs(t, ADA);
    const bea = await signInAs(t, BEA);

    const linked = await roundTrip(GOOGLE_ADA, () =>
      t.app.inject({
        method: 'POST',
        url: '/api/v1/me/oauth/google/link',
        headers: ada,
        payload: CONFIRM,
      }),
    );
    expect(linked).toEqual({ linked: 'google' });
    expect(t.mailer.sent.map((mail) => mail.kind)).toContain('oauth_linked');

    const list = await t.app.inject({ method: 'GET', url: '/api/v1/me/oauth', headers: ada });
    expect(oauthIdentityListSchema.parse(list.json()).items).toEqual([
      expect.objectContaining({ provider: 'google', email: 'ada@gmail.com' }),
    ]);
    const beaList = await t.app.inject({ method: 'GET', url: '/api/v1/me/oauth', headers: bea });
    expect(beaList.json()).toEqual({ items: [] });

    const again = await t.app.inject({
      method: 'POST',
      url: '/api/v1/me/oauth/google/link',
      headers: ada,
      payload: CONFIRM,
    });
    expect(again.statusCode).toBe(409);

    const byBea = await t.app.inject({
      method: 'DELETE',
      url: '/api/v1/me/oauth/google',
      headers: bea,
    });
    expect(byBea.statusCode).toBe(404);
    const byAda = await t.app.inject({
      method: 'DELETE',
      url: '/api/v1/me/oauth/google',
      headers: ada,
    });
    expect(byAda.statusCode).toBe(204);
    expect(await t.oauthIdentities.listByUser(ADA.id)).toEqual([]);
  });

  it('una sesión sin la contraseña no puede vincular Google', async () => {
    const ada = await signInAs(t, ADA);

    const res = await t.app.inject({
      method: 'POST',
      url: '/api/v1/me/oauth/google/link',
      headers: ada,
      payload: { password: 'no es la de Ada' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ code: 'invalid_password' });
    expect(res.cookies).toEqual([]);
  });

  it('un proveedor que no existe da 404', async () => {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/v1/auth/oauth/github/start',
      payload: {},
    });

    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ code: 'oauth_provider_not_found' });
  });
});
