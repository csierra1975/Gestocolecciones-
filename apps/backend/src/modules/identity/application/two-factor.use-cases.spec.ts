import { identityFixture, type IdentityFixture } from '../testing/identity-fixture.js';
import { FakeTotp } from '../testing/fake-totp.js';
import { aUser } from '../testing/user.builder.js';
import { CompleteMfaLogin } from './complete-mfa-login.use-case.js';
import { ConfirmTotpEnrollment } from './confirm-totp-enrollment.use-case.js';
import { DisableTotp } from './disable-totp.use-case.js';
import { GetTwoFactorStatus } from './get-two-factor-status.use-case.js';
import { LogIn } from './log-in.use-case.js';
import { RegenerateRecoveryCodes } from './regenerate-recovery-codes.use-case.js';
import { StartTotpEnrollment } from './start-totp-enrollment.use-case.js';

const CORRECT_HORSE = 'caballo correcto pila grapa';
const client = { userAgent: 'Firefox', ip: '203.0.113.7' };

describe('verificación en dos pasos', () => {
  let f: IdentityFixture;
  let start: StartTotpEnrollment;
  let confirm: ConfirmTotpEnrollment;
  let status: GetTwoFactorStatus;
  let disable: DisableTotp;
  let regenerate: RegenerateRecoveryCodes;
  let logIn: LogIn;
  let completeLogin: CompleteMfaLogin;

  beforeEach(async () => {
    f = identityFixture();
    start = new StartTotpEnrollment(
      f.users,
      f.passwordConfirmation,
      f.totpFactors,
      f.totp,
      f.cipher,
      f.clock,
    );
    confirm = new ConfirmTotpEnrollment(
      f.users,
      f.totpFactors,
      f.totp,
      f.cipher,
      f.recoveryCodeIssuer,
      f.mailer,
      f.clock,
    );
    status = new GetTwoFactorStatus(f.totpFactors, f.recoveryCodes);
    disable = new DisableTotp(f.users, f.totpFactors, f.recoveryCodes, f.twoFactorGuard, f.mailer);
    regenerate = new RegenerateRecoveryCodes(
      f.users,
      f.totpFactors,
      f.twoFactorGuard,
      f.recoveryCodeIssuer,
    );
    logIn = new LogIn(f.users, f.hasher, f.sessionIssuer, f.loginThrottle, f.mfaChallenges);
    completeLogin = new CompleteMfaLogin(
      f.tokens,
      f.users,
      f.generator,
      f.twoFactorGuard,
      f.sessionIssuer,
      f.clock,
    );
    await f.users.save(
      aUser()
        .withId('u1')
        .withEmail('ada@example.com')
        .withPasswordHash(`hashed:${CORRECT_HORSE}`)
        .withLocale('en')
        .verified()
        .build(),
    );
  });

  const code = (offsetSteps = 0) => FakeTotp.codeAt(f.clock.now(), offsetSteps);
  const nextStep = () => f.clock.advance(30_000);

  /** Activa TOTP y devuelve los códigos de recuperación. */
  async function enable(): Promise<string[]> {
    const started = await start.execute({ userId: 'u1', password: CORRECT_HORSE, ip: null });
    if (!started.ok) throw new Error(started.error.code);
    const confirmed = await confirm.execute({ userId: 'u1', code: code() });
    if (!confirmed.ok) throw new Error(confirmed.error.code);
    nextStep();
    return confirmed.value.recoveryCodes;
  }

  async function challenge(): Promise<string> {
    const result = await logIn.execute({
      email: 'ada@example.com',
      password: CORRECT_HORSE,
      client,
    });
    if (!result.ok || result.value.kind !== 'mfa_required') throw new Error('sin reto');
    return result.value.challenge.mfaToken;
  }

  describe('alta', () => {
    it('pide la contraseña y guarda el secreto cifrado, pendiente de confirmar', async () => {
      const wrong = await start.execute({ userId: 'u1', password: 'otra', ip: null });
      expect(!wrong.ok && wrong.error.code).toBe('invalid_password');

      const started = await start.execute({ userId: 'u1', password: CORRECT_HORSE, ip: null });

      expect(started.ok && started.value).toEqual({
        secret: 'SECRET1',
        provisioningUri: 'otpauth://totp/Gestocolecciones:ada@example.com?secret=SECRET1',
      });
      const factor = await f.totpFactors.findByUser('u1');
      expect(factor?.secretCiphertext).toBe('enc(SECRET1)');
      expect(factor?.isConfirmed).toBe(false);
      expect(await status.execute({ userId: 'u1' })).toEqual({
        totpEnabled: false,
        recoveryCodesRemaining: 0,
      });
    });

    it('al confirmar entrega diez códigos de recuperación y avisa por email', async () => {
      const codes = await enable();

      expect(codes).toHaveLength(10);
      expect(codes[0]).toBe('AAAA-AAAA-AA01');
      expect(await status.execute({ userId: 'u1' })).toEqual({
        totpEnabled: true,
        recoveryCodesRemaining: 10,
      });
      expect(f.mailer.sent.at(-1)).toEqual({
        kind: 'two_factor_enabled',
        to: 'ada@example.com',
        locale: 'en',
      });
    });

    it('un código erróneo no confirma, y sin alta pendiente no hay nada que confirmar', async () => {
      const missing = await confirm.execute({ userId: 'u1', code: code() });
      expect(!missing.ok && missing.error.code).toBe('totp_enrollment_missing');

      await start.execute({ userId: 'u1', password: CORRECT_HORSE, ip: null });
      for (const bad of [code(3), 'ABCD-EFGH-JKMN']) {
        const result = await confirm.execute({ userId: 'u1', code: bad });
        expect(!result.ok && result.error.code).toBe('invalid_code');
      }
      expect((await f.totpFactors.findByUser('u1'))?.isConfirmed).toBe(false);
    });

    it('no se puede empezar otra alta ni confirmar dos veces con TOTP ya activo', async () => {
      await enable();

      const again = await start.execute({ userId: 'u1', password: CORRECT_HORSE, ip: null });
      expect(!again.ok && again.error.code).toBe('totp_already_enabled');
      const reconfirm = await confirm.execute({ userId: 'u1', code: code() });
      expect(!reconfirm.ok && reconfirm.error.code).toBe('totp_already_enabled');
    });
  });

  describe('login', () => {
    it('sin TOTP activo, la contraseña da la sesión directamente', async () => {
      await start.execute({ userId: 'u1', password: CORRECT_HORSE, ip: null });

      const result = await logIn.execute({
        email: 'ada@example.com',
        password: CORRECT_HORSE,
        client,
      });

      expect(result.ok && result.value.kind).toBe('session');
    });

    it('con TOTP activo, la contraseña da un reto y el código completa la sesión', async () => {
      await enable();
      const mfaToken = await challenge();
      expect(f.sessions.all()).toHaveLength(0);

      const result = await completeLogin.execute({ mfaToken, code: code(), client });

      expect(result.ok && result.value.user.id).toBe('u1');
      expect(f.sessions.all()).toHaveLength(1);
      const reused = await completeLogin.execute({ mfaToken, code: code(1), client });
      expect(!reused.ok && reused.error.code).toBe('mfa_challenge_expired');
    });

    it('un reto nuevo invalida el anterior, y el reto caduca a los 5 minutos', async () => {
      await enable();
      const first = await challenge();
      const second = await challenge();

      const old = await completeLogin.execute({ mfaToken: first, code: code(), client });
      expect(!old.ok && old.error.code).toBe('mfa_challenge_expired');

      f.clock.advance(5 * 60_000);
      const late = await completeLogin.execute({ mfaToken: second, code: code(), client });
      expect(!late.ok && late.error.code).toBe('mfa_challenge_expired');
    });

    it('un código ya usado no vale otra vez, aunque siga en su ventana', async () => {
      await enable();
      const current = code();
      const ok = await completeLogin.execute({
        mfaToken: await challenge(),
        code: current,
        client,
      });
      expect(ok.ok).toBe(true);

      const replay = await completeLogin.execute({
        mfaToken: await challenge(),
        code: current,
        client,
      });
      expect(!replay.ok && replay.error.code).toBe('invalid_code');
    });

    it('cada código de recuperación sirve una vez, escrito como sea', async () => {
      const [first = ''] = await enable();

      const used = await completeLogin.execute({
        mfaToken: await challenge(),
        code: ` ${first.toLowerCase().replaceAll('-', ' ')} `,
        client,
      });
      expect(used.ok).toBe(true);
      expect((await status.execute({ userId: 'u1' })).recoveryCodesRemaining).toBe(9);

      const again = await completeLogin.execute({
        mfaToken: await challenge(),
        code: first,
        client,
      });
      expect(!again.ok && again.error.code).toBe('invalid_code');
    });

    it('los fallos bloquean el segundo paso y acertar la contraseña no los reinicia', async () => {
      await enable();
      for (let attempt = 0; attempt < 5; attempt++) {
        const result = await completeLogin.execute({
          mfaToken: await challenge(),
          code: code(5),
          client,
        });
        expect(!result.ok && result.error.code).toBe('invalid_code');
      }

      const locked = await completeLogin.execute({
        mfaToken: await challenge(),
        code: code(),
        client,
      });

      expect(!locked.ok && locked.error.code).toBe('login_locked');
      expect(f.sessions.all()).toHaveLength(0);
    });
  });

  describe('ajustes con TOTP activo', () => {
    it('renovar los códigos pide un código válido y anula los anteriores', async () => {
      const [old = ''] = await enable();
      const bad = await regenerate.execute({ userId: 'u1', code: code(5), ip: null });
      expect(!bad.ok && bad.error.code).toBe('invalid_code');

      const renewed = await regenerate.execute({ userId: 'u1', code: code(), ip: null });

      expect(renewed.ok && renewed.value.recoveryCodes[0]).toBe('BBBB-BBBB-BB01');
      const withOld = await completeLogin.execute({
        mfaToken: await challenge(),
        code: old,
        client,
      });
      expect(!withOld.ok && withOld.error.code).toBe('invalid_code');
    });

    it('desactivar pide un código, borra todo y avisa; después el login no pide reto', async () => {
      const [recovery = ''] = await enable();
      const bad = await disable.execute({ userId: 'u1', code: 'ZZZZ-ZZZZ-ZZZZ', ip: null });
      expect(!bad.ok && bad.error.code).toBe('invalid_code');

      expect((await disable.execute({ userId: 'u1', code: recovery, ip: null })).ok).toBe(true);

      expect(await status.execute({ userId: 'u1' })).toEqual({
        totpEnabled: false,
        recoveryCodesRemaining: 0,
      });
      expect(f.mailer.sent.at(-1)?.kind).toBe('two_factor_disabled');
      const login = await logIn.execute({
        email: 'ada@example.com',
        password: CORRECT_HORSE,
        client,
      });
      expect(login.ok && login.value.kind).toBe('session');
    });

    it('sin TOTP activo no hay nada que desactivar ni renovar', async () => {
      const off = await disable.execute({ userId: 'u1', code: code(), ip: null });
      expect(!off.ok && off.error.code).toBe('totp_not_enabled');
      const renew = await regenerate.execute({ userId: 'u1', code: code(), ip: null });
      expect(!renew.ok && renew.error.code).toBe('totp_not_enabled');
    });
  });
});
