import {
  mfaChallengeResponseSchema,
  problemDetailsSchema,
  recoveryCodesResponseSchema,
  sessionResponseSchema,
  totpSetupResponseSchema,
  twoFactorStatusSchema,
} from '@gestocolecciones/contracts';
import { FakeTotp } from '../src/modules/identity/testing/fake-totp.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const CORRECT_HORSE = 'caballo correcto pila grapa';
const ADA = { id: '00000000-0000-7000-8000-000000000001', email: 'ada@example.com' };

describe('Verificación en dos pasos (e2e)', () => {
  let t: TestApp;
  let auth: { authorization: string };

  beforeEach(async () => {
    t = await createTestApp();
    auth = await signInAs(t, ADA);
  });

  afterEach(async () => {
    await t.close();
  });

  const code = (offsetSteps = 0) => FakeTotp.codeAt(t.clock.now(), offsetSteps);

  const post = (url: string, payload: object, headers: object = auth) =>
    t.app.inject({ method: 'POST', url: `/api/v1${url}`, payload, headers: { ...headers } });

  const login = () => post('/auth/login', { email: ADA.email, password: CORRECT_HORSE }, {});

  async function enable(): Promise<string[]> {
    const setup = await post('/me/two-factor/totp/setup', { password: CORRECT_HORSE });
    expect(setup.statusCode).toBe(200);
    totpSetupResponseSchema.parse(setup.json());
    const confirmed = await post('/me/two-factor/totp/confirm', { code: code(-1) });
    expect(confirmed.statusCode).toBe(200);
    return recoveryCodesResponseSchema.parse(confirmed.json()).recoveryCodes;
  }

  it('activa TOTP, y desde entonces el login pide el segundo paso', async () => {
    const codes = await enable();
    expect(codes).toHaveLength(10);
    const status = await t.app.inject({
      method: 'GET',
      url: '/api/v1/me/two-factor',
      headers: auth,
    });
    expect(twoFactorStatusSchema.parse(status.json())).toEqual({
      totpEnabled: true,
      recoveryCodesRemaining: 10,
    });

    const first = await login();
    expect(first.statusCode).toBe(200);
    expect(first.cookies).toHaveLength(0);
    const { mfaToken } = mfaChallengeResponseSchema.parse(first.json());

    const wrong = await post('/auth/login/mfa', { mfaToken, code: code(5) }, {});
    expect(wrong.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(wrong.json()).code).toBe('invalid_code');

    const done = await post('/auth/login/mfa', { mfaToken, code: code() }, {});
    expect(done.statusCode).toBe(200);
    expect(sessionResponseSchema.parse(done.json()).user.email).toBe(ADA.email);
    expect(done.cookies.map((cookie) => cookie.name)).toContain('refresh_token');

    const again = await post('/auth/login/mfa', { mfaToken, code: code(1) }, {});
    expect(again.statusCode).toBe(401);
    expect(problemDetailsSchema.parse(again.json()).code).toBe('mfa_challenge_expired');
  });

  it('un código de recuperación completa el login y luego se puede desactivar', async () => {
    const [recovery = '', another = ''] = await enable();
    const { mfaToken } = mfaChallengeResponseSchema.parse((await login()).json());

    const done = await post('/auth/login/mfa', { mfaToken, code: recovery }, {});
    expect(done.statusCode).toBe(200);

    const disabled = await post('/me/two-factor/totp/disable', { code: another });
    expect(disabled.statusCode).toBe(204);
    expect(sessionResponseSchema.safeParse((await login()).json()).success).toBe(true);
    expect(t.mailer.sent.map((mail) => mail.kind)).toEqual([
      'two_factor_enabled',
      'two_factor_disabled',
    ]);
  });

  it('pide la contraseña para empezar y valida la entrada', async () => {
    const wrong = await post('/me/two-factor/totp/setup', { password: 'otra cosa' });
    expect(wrong.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(wrong.json()).code).toBe('invalid_password');

    const extra = await post('/me/two-factor/totp/confirm', { code: code(), userId: 'x' });
    expect(extra.statusCode).toBe(400);

    const notEnabled = await post('/me/two-factor/recovery-codes', { code: code() });
    expect(notEnabled.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(notEnabled.json()).code).toBe('totp_not_enabled');
  });

  it('los ajustes son siempre de la persona del token', async () => {
    await enable();
    const bea = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000002',
      email: 'bea@example.com',
    });

    const status = await t.app.inject({
      method: 'GET',
      url: '/api/v1/me/two-factor',
      headers: bea,
    });
    expect(twoFactorStatusSchema.parse(status.json()).totpEnabled).toBe(false);
    const disable = await post('/me/two-factor/totp/disable', { code: code() }, bea);
    expect(disable.statusCode).toBe(409);

    const anonymous = await post('/me/two-factor/totp/setup', { password: CORRECT_HORSE }, {});
    expect(anonymous.statusCode).toBe(401);
  });
});
