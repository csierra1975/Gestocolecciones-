import {
  passkeyCeremonySchema,
  passkeyListSchema,
  passkeySchema,
  problemDetailsSchema,
  sessionResponseSchema,
} from '@gestocolecciones/contracts';
import { SoftwareAuthenticator } from '../src/modules/identity/testing/software-authenticator.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const CORRECT_HORSE = 'caballo correcto pila grapa';
const ADA = { id: '00000000-0000-7000-8000-000000000001', email: 'ada@example.com' };
const BEA = { id: '00000000-0000-7000-8000-000000000002', email: 'bea@example.com' };

type CreationOptions = { challenge: string; user: { id: string } };

describe('Passkeys (e2e)', () => {
  let t: TestApp;
  let ada: { authorization: string };
  let phone: SoftwareAuthenticator;

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, ADA);
    // La app de test usa el APP_URL por defecto: http://localhost:4200.
    phone = new SoftwareAuthenticator({ rpId: 'localhost', origin: 'http://localhost:4200' });
  });

  afterEach(async () => {
    await t.close();
  });

  const post = (url: string, payload?: object, headers: object = ada) =>
    t.app.inject({ method: 'POST', url: `/api/v1${url}`, payload, headers: { ...headers } });

  async function addPasskey(headers = ada, authenticator = phone, name = 'Mi móvil') {
    const start = await post(
      '/me/passkeys/registration/options',
      { password: CORRECT_HORSE },
      headers,
    );
    expect(start.statusCode).toBe(200);
    const ceremony = passkeyCeremonySchema.parse(start.json());
    const credential = authenticator.register(ceremony.options as CreationOptions);
    return post(
      '/me/passkeys/registration/verify',
      { challengeId: ceremony.challengeId, name, credential },
      headers,
    );
  }

  async function loginWithPasskey(index = 0) {
    const start = await post('/auth/passkey/options', undefined, {});
    const ceremony = passkeyCeremonySchema.parse(start.json());
    const credential = phone.authenticate(ceremony.options as { challenge: string }, index);
    return post('/auth/passkey/verify', { challengeId: ceremony.challengeId, credential }, {});
  }

  it('añade una passkey con la contraseña y entra con ella sin escribir nada', async () => {
    const added = await addPasskey();
    expect(added.statusCode).toBe(201);
    expect(passkeySchema.parse(added.json())).toMatchObject({
      name: 'Mi móvil',
      deviceType: 'multiDevice',
      lastUsedAt: null,
    });
    expect(t.mailer.sent.at(-1)?.kind).toBe('passkey_added');

    const login = await loginWithPasskey();
    expect(login.statusCode).toBe(200);
    expect(sessionResponseSchema.parse(login.json()).user.email).toBe(ADA.email);
    expect(login.cookies.map((cookie) => cookie.name)).toContain('refresh_token');

    const list = await t.app.inject({ method: 'GET', url: '/api/v1/me/passkeys', headers: ada });
    expect(passkeyListSchema.parse(list.json()).items[0]?.lastUsedAt).not.toBeNull();
  });

  it('pide la contraseña, y un reto no sirve dos veces', async () => {
    const wrong = await post('/me/passkeys/registration/options', { password: 'otra' });
    expect(wrong.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(wrong.json()).code).toBe('invalid_password');

    const start = await post('/me/passkeys/registration/options', { password: CORRECT_HORSE });
    const ceremony = passkeyCeremonySchema.parse(start.json());
    const credential = phone.register(ceremony.options as CreationOptions);
    const payload = { challengeId: ceremony.challengeId, credential };
    expect((await post('/me/passkeys/registration/verify', payload)).statusCode).toBe(201);
    const replay = await post('/me/passkeys/registration/verify', payload);
    expect(replay.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(replay.json()).code).toBe('invalid_passkey');
  });

  it('el reto de registro de una persona no vale para otra', async () => {
    const bea = await signInAs(t, BEA);
    const start = await post('/me/passkeys/registration/options', { password: CORRECT_HORSE });
    const ceremony = passkeyCeremonySchema.parse(start.json());
    const credential = phone.register(ceremony.options as CreationOptions);

    const stolen = await post(
      '/me/passkeys/registration/verify',
      { challengeId: ceremony.challengeId, credential },
      bea,
    );

    expect(stolen.statusCode).toBe(400);
  });

  it('una firma que no cuadra no abre sesión', async () => {
    await addPasskey();
    const start = await post('/auth/passkey/options', undefined, {});
    const ceremony = passkeyCeremonySchema.parse(start.json());
    const credential = phone.authenticate({ challenge: 'otro-reto' });

    const login = await post(
      '/auth/passkey/verify',
      { challengeId: ceremony.challengeId, credential },
      {},
    );

    expect(login.statusCode).toBe(401);
    expect(problemDetailsSchema.parse(login.json()).code).toBe('passkey_login_failed');
  });

  it('cada persona solo ve y borra sus passkeys (404 para las ajenas)', async () => {
    const bea = await signInAs(t, BEA);
    const { id } = passkeySchema.parse((await addPasskey()).json());

    const beaList = await t.app.inject({ method: 'GET', url: '/api/v1/me/passkeys', headers: bea });
    expect(passkeyListSchema.parse(beaList.json()).items).toEqual([]);
    const foreign = await t.app.inject({
      method: 'DELETE',
      url: `/api/v1/me/passkeys/${id}`,
      headers: bea,
    });
    expect(foreign.statusCode).toBe(404);

    const own = await t.app.inject({
      method: 'DELETE',
      url: `/api/v1/me/passkeys/${id}`,
      headers: ada,
    });
    expect(own.statusCode).toBe(204);
    expect((await loginWithPasskey()).statusCode).toBe(401);
  });

  it('rechaza credenciales con campos de más arriba', async () => {
    const start = await post('/me/passkeys/registration/options', { password: CORRECT_HORSE });
    const ceremony = passkeyCeremonySchema.parse(start.json());
    const credential = { ...phone.register(ceremony.options as CreationOptions), extra: 1 };

    const res = await post('/me/passkeys/registration/verify', {
      challengeId: ceremony.challengeId,
      credential,
    });

    expect(res.statusCode).toBe(400);
  });
});
