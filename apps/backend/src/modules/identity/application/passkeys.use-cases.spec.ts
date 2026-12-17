import { MAX_PASSKEYS_PER_USER } from '../domain/passkey.js';
import {
  identityFixture,
  WEB_AUTHN_TEST_SETTINGS,
  type IdentityFixture,
} from '../testing/identity-fixture.js';
import { aPasskey } from '../testing/passkey.builder.js';
import { SoftwareAuthenticator } from '../testing/software-authenticator.js';
import { TotpFactor } from '../domain/totp-factor.js';
import { FakeTotp } from '../testing/fake-totp.js';
import { aUser } from '../testing/user.builder.js';
import { DeletePasskey } from './delete-passkey.use-case.js';
import { FinishPasskeyLogin } from './finish-passkey-login.use-case.js';
import { FinishPasskeyRegistration } from './finish-passkey-registration.use-case.js';
import { ListPasskeys } from './list-passkeys.use-case.js';
import { PASSKEY_CHALLENGE_TTL_MS } from './passkey-ceremony.js';
import { StartPasskeyLogin } from './start-passkey-login.use-case.js';
import { StartPasskeyRegistration } from './start-passkey-registration.use-case.js';

const CORRECT_HORSE = 'caballo correcto pila grapa';
const client = { userAgent: 'Firefox', ip: '203.0.113.7' };
type CreationOptions = { challenge: string; user: { id: string } };

describe('passkeys', () => {
  let f: IdentityFixture;
  let device: SoftwareAuthenticator;
  let startRegistration: StartPasskeyRegistration;
  let finishRegistration: FinishPasskeyRegistration;
  let startLogin: StartPasskeyLogin;
  let finishLogin: FinishPasskeyLogin;

  beforeEach(async () => {
    f = identityFixture();
    device = new SoftwareAuthenticator({
      rpId: WEB_AUTHN_TEST_SETTINGS.rpId,
      origin: WEB_AUTHN_TEST_SETTINGS.origins[0] ?? '',
    });
    startRegistration = new StartPasskeyRegistration(
      f.users,
      f.passwordConfirmation,
      f.totpFactors,
      f.twoFactorGuard,
      f.passkeys,
      f.webAuthn,
      f.passkeyChallenges,
      f.generator,
    );
    finishRegistration = new FinishPasskeyRegistration(
      f.users,
      f.passkeys,
      f.webAuthn,
      f.passkeyChallenges,
      f.mailer,
      f.ids,
      f.clock,
    );
    startLogin = new StartPasskeyLogin(f.webAuthn, f.passkeyChallenges, f.generator);
    finishLogin = new FinishPasskeyLogin(
      f.users,
      f.passkeys,
      f.webAuthn,
      f.passkeyChallenges,
      f.sessionIssuer,
      f.clock,
    );
    await f.users.save(
      aUser()
        .withId('u1')
        .withEmail('ada@example.com')
        .withPasswordHash(`hashed:${CORRECT_HORSE}`)
        .verified()
        .build(),
    );
  });

  async function register(name = '  Mi   móvil ') {
    const started = await startRegistration.execute({
      userId: 'u1',
      password: CORRECT_HORSE,
      ip: null,
    });
    if (!started.ok) throw new Error(started.error.code);
    const credential = device.register(started.value.options as CreationOptions);
    return finishRegistration.execute({
      userId: 'u1',
      challengeId: started.value.challengeId,
      name,
      credential,
    });
  }

  async function login() {
    const { challengeId, options } = await startLogin.execute();
    const credential = device.authenticate(options as { challenge: string });
    return finishLogin.execute({
      challengeId,
      credentialId: String(credential['id']),
      credential,
      client,
    });
  }

  it('registra la passkey con su nombre limpio, sin exponer la clave, y avisa', async () => {
    const result = await register();

    expect(result.ok && result.value).toEqual({
      id: 'id-1',
      name: 'Mi móvil',
      deviceType: 'multiDevice',
      backedUp: true,
      createdAt: f.clock.now(),
      lastUsedAt: null,
    });
    expect(f.mailer.sent.at(-1)?.kind).toBe('passkey_added');
    expect(await new ListPasskeys(f.passkeys).execute({ userId: 'u1' })).toHaveLength(1);
  });

  describe('con la verificación en dos pasos activa', () => {
    beforeEach(async () => {
      const factor = TotpFactor.enroll({
        userId: 'u1',
        secretCiphertext: f.cipher.encrypt('secreto'),
        now: f.clock.now(),
      });
      factor.confirm(FakeTotp.stepAt(f.clock.now()) - 1, f.clock.now());
      await f.totpFactors.save(factor);
    });

    it('pide además un código: sin él no hay opciones de registro', async () => {
      const started = await startRegistration.execute({
        userId: 'u1',
        password: CORRECT_HORSE,
        ip: null,
      });
      expect(!started.ok && started.error).toMatchObject({
        code: 'two_factor_code_required',
        issues: [{ path: 'code', code: 'required' }],
      });
    });

    it('acepta un código válido y rechaza uno erróneo', async () => {
      const wrong = await startRegistration.execute({
        userId: 'u1',
        password: CORRECT_HORSE,
        code: '000000',
        ip: null,
      });
      expect(!wrong.ok && wrong.error.code).toBe('invalid_code');

      const started = await startRegistration.execute({
        userId: 'u1',
        password: CORRECT_HORSE,
        code: FakeTotp.codeAt(f.clock.now()),
        ip: null,
      });
      expect(started.ok).toBe(true);
    });
  });

  it('las contraseñas erróneas cuentan para el bloqueo progresivo del login', async () => {
    for (let i = 0; i < 5; i++) {
      const wrong = await startRegistration.execute({
        userId: 'u1',
        password: 'otra contraseña larga',
        ip: '203.0.113.7',
      });
      expect(!wrong.ok && wrong.error.code).toBe('invalid_password');
    }

    const locked = await startRegistration.execute({
      userId: 'u1',
      password: CORRECT_HORSE,
      ip: '203.0.113.7',
    });
    expect(!locked.ok && locked.error.code).toBe('login_locked');
  });

  it('las opciones excluyen las passkeys que ya tiene', async () => {
    await register();

    const started = await startRegistration.execute({
      userId: 'u1',
      password: CORRECT_HORSE,
      ip: null,
    });

    const options = started.ok ? started.value.options : {};
    expect((options as { excludeCredentials: unknown[] }).excludeCredentials).toHaveLength(1);
  });

  it('no deja pasar del máximo de passkeys', async () => {
    for (let index = 0; index < MAX_PASSKEYS_PER_USER; index++) {
      await f.passkeys.save(
        aPasskey().withId(`p${index}`).ownedBy('u1').withCredentialId(`c${index}`).build(),
      );
    }

    const started = await startRegistration.execute({
      userId: 'u1',
      password: CORRECT_HORSE,
      ip: null,
    });

    expect(!started.ok && started.error.code).toBe('passkey_limit_reached');
  });

  it('el reto caduca a los 5 minutos', async () => {
    const started = await startRegistration.execute({
      userId: 'u1',
      password: CORRECT_HORSE,
      ip: null,
    });
    if (!started.ok) throw new Error(started.error.code);
    const credential = device.register(started.value.options as CreationOptions);
    f.clock.advance(PASSKEY_CHALLENGE_TTL_MS);

    const result = await finishRegistration.execute({
      userId: 'u1',
      challengeId: started.value.challengeId,
      name: '',
      credential,
    });

    expect(!result.ok && result.error.code).toBe('invalid_passkey');
  });

  it('entra con la passkey, guarda el contador y la fecha de uso', async () => {
    await register();
    f.clock.advance(60_000);

    const result = await login();

    expect(result.ok && result.value.user.id).toBe('u1');
    expect((await f.passkeys.listByUser('u1'))[0]?.toSnapshot()).toMatchObject({
      counter: 1,
      lastUsedAt: f.clock.now(),
    });
  });

  it.each([
    ['desactivada', aUser().withId('u1').withStatus('disabled').verified()],
    ['sin verificar el email', aUser().withId('u1')],
  ])('una cuenta %s no entra con passkey', async (_, builder) => {
    await register();
    await f.users.save(builder.withEmail('ada@example.com').build());

    const result = await login();

    expect(!result.ok && result.error.code).toBe('passkey_login_failed');
  });

  it('un reto de registro no sirve para entrar', async () => {
    await register();
    const started = await startRegistration.execute({
      userId: 'u1',
      password: CORRECT_HORSE,
      ip: null,
    });
    if (!started.ok) throw new Error(started.error.code);
    const credential = device.authenticate(started.value.options as { challenge: string });

    const result = await finishLogin.execute({
      challengeId: started.value.challengeId,
      credentialId: String(credential['id']),
      credential,
      client,
    });

    expect(!result.ok && result.error.code).toBe('passkey_login_failed');
  });

  it('borrar una passkey ajena es como si no existiera', async () => {
    await f.passkeys.save(aPasskey().withId('p1').ownedBy('otra').build());
    const remove = new DeletePasskey(f.passkeys);

    const result = await remove.execute({ userId: 'u1', passkeyId: 'p1' });

    expect(!result.ok && result.error.code).toBe('passkey_not_found');
    expect(await f.passkeys.listByUser('otra')).toHaveLength(1);
  });
});
