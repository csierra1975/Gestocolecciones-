import { OAuthIdentity } from '../domain/oauth-identity.js';
import { TotpFactor } from '../domain/totp-factor.js';
import { FakeTotp } from '../testing/fake-totp.js';
import {
  identityFixture,
  OAUTH_TEST_APP_URL,
  type IdentityFixture,
} from '../testing/identity-fixture.js';
import { aUser } from '../testing/user.builder.js';
import { CompleteOAuthLogin } from './complete-oauth-login.use-case.js';
import { HandleOAuthCallback } from './handle-oauth-callback.use-case.js';
import { ListOAuthIdentities } from './list-oauth-identities.use-case.js';
import { ListOAuthProviders } from './list-oauth-providers.use-case.js';
import { OAUTH_FLOW_TTL_MS } from './oauth-flow-starter.js';
import type { OAuthFlowStart } from './oauth-flow-starter.js';
import type { OAuthProfile } from './ports/oauth-provider.js';
import type { Result } from '../../../shared-kernel/domain/result.js';
import { StartOAuthLink } from './start-oauth-link.use-case.js';
import { StartOAuthLogin } from './start-oauth-login.use-case.js';
import { UnlinkOAuthIdentity } from './unlink-oauth-identity.use-case.js';

const client = { userAgent: 'Firefox', ip: '203.0.113.7' };
const ADA_GOOGLE: OAuthProfile = { subject: 'g-ada', email: 'Ada@Gmail.com', emailVerified: true };

describe('login social', () => {
  let f: IdentityFixture;
  let startLogin: StartOAuthLogin;
  let startLink: StartOAuthLink;
  let callback: HandleOAuthCallback;
  let complete: CompleteOAuthLogin;

  beforeEach(() => {
    f = identityFixture();
    startLogin = new StartOAuthLogin(f.oauthStarter);
    startLink = new StartOAuthLink(
      f.users,
      f.passwordConfirmation,
      f.totpFactors,
      f.twoFactorGuard,
      f.oauthIdentities,
      f.oauthStarter,
    );
    callback = new HandleOAuthCallback(
      f.oauthProviders,
      f.oauthStates,
      f.oauthIdentities,
      f.users,
      f.tokens,
      f.hasher,
      f.generator,
      f.mailer,
      f.ids,
      f.clock,
      OAUTH_TEST_APP_URL,
    );
    complete = new CompleteOAuthLogin(
      f.tokens,
      f.users,
      f.generator,
      f.mfaChallenges,
      f.sessionIssuer,
      f.clock,
    );
  });

  const link = (overrides: { password?: string; code?: string } = {}) =>
    startLink.execute({
      userId: 'u1',
      provider: 'google',
      // La del builder de usuarios.
      password: 'correct horse battery',
      ip: client.ip,
      ...overrides,
    });

  /** Ida al proveedor, la persona elige cuenta y vuelta con la cookie del mismo navegador. */
  async function roundTrip(
    profile: OAuthProfile,
    start: Promise<Result<OAuthFlowStart, unknown>> = startLogin.execute({
      provider: 'google',
      locale: 'en',
    }),
  ) {
    const started = await start;
    if (!started.ok) {
      throw new Error('no arrancó');
    }
    const state = f.google.lastState();
    return callback.execute({
      provider: 'google',
      state,
      code: f.google.approve(state, profile),
      error: undefined,
      browserBinding: started.value.browserBinding,
    });
  }

  it('lista los proveedores configurados', () => {
    expect(new ListOAuthProviders(f.oauthProviders).execute()).toEqual(['google']);
  });

  it('la ida lleva state, nonce, PKCE y la URL de vuelta de la API', async () => {
    const started = await startLogin.execute({ provider: 'google', locale: 'es' });

    expect(started.ok && started.value.authorizationUrl).toMatch(
      /^https:\/\/accounts\.example\.com/,
    );
    const [request] = f.google.requests;
    expect(request?.redirectUri).toBe(
      'https://colecciones.example.com/api/v1/auth/oauth/google/callback',
    );
    expect(new Set([request?.state, request?.nonce, request?.codeVerifier]).size).toBe(3);
  });

  it('un proveedor no configurado da 404', async () => {
    const started = await startLogin.execute({ provider: 'github', locale: 'es' });

    expect(!started.ok && started.error.code).toBe('oauth_provider_not_found');
  });

  describe('entrar', () => {
    it('sin cuenta previa crea una con el email verificado del proveedor y da un ticket', async () => {
      const outcome = await roundTrip(ADA_GOOGLE);

      expect(outcome.kind).toBe('login');
      const user = await f.users.findById('id-1');
      expect(user?.email.value).toBe('ada@gmail.com');
      expect(user?.isEmailVerified).toBe(true);
      expect(user?.locale).toBe('en');
      expect((await f.oauthIdentities.findBySubject('google', 'g-ada'))?.userId).toBe(user?.id);
    });

    it('el ticket da la sesión una sola vez', async () => {
      const outcome = await roundTrip(ADA_GOOGLE);
      const ticket = outcome.kind === 'login' ? outcome.ticket : '';

      const first = await complete.execute({ ticket, client });
      const second = await complete.execute({ ticket, client });

      expect(first.ok && first.value.kind).toBe('session');
      expect(!second.ok && second.error.code).toBe('oauth_ticket_invalid');
    });

    it('el ticket caduca a los dos minutos', async () => {
      const outcome = await roundTrip(ADA_GOOGLE);
      f.clock.advance(2 * 60 * 1000);

      const result = await complete.execute({
        ticket: outcome.kind === 'login' ? outcome.ticket : '',
        client,
      });

      expect(!result.ok && result.error.code).toBe('oauth_ticket_invalid');
    });

    it('con el proveedor ya vinculado entra en esa cuenta aunque cambie el email', async () => {
      await f.users.save(aUser().withId('u1').verified().build());
      await f.oauthIdentities.add(
        OAuthIdentity.link({
          userId: 'u1',
          provider: 'google',
          subject: 'g-ada',
          email: 'antiguo@gmail.com',
          createdAt: f.clock.now(),
        }),
      );

      const outcome = await roundTrip(ADA_GOOGLE);
      const result = await complete.execute({
        ticket: outcome.kind === 'login' ? outcome.ticket : '',
        client,
      });

      expect(result.ok && result.value.kind === 'session' && result.value.tokens.user.id).toBe(
        'u1',
      );
    });

    it('con la verificación en dos pasos activa pide el código', async () => {
      await f.users.save(aUser().withId('u1').verified().build());
      await f.oauthIdentities.add(
        OAuthIdentity.link({
          userId: 'u1',
          provider: 'google',
          subject: 'g-ada',
          email: null,
          createdAt: f.clock.now(),
        }),
      );
      const factor = TotpFactor.enroll({
        userId: 'u1',
        secretCiphertext: f.cipher.encrypt('semilla'),
        now: f.clock.now(),
      });
      factor.confirm(FakeTotp.stepAt(f.clock.now()) - 1, f.clock.now());
      await f.totpFactors.save(factor);

      const outcome = await roundTrip(ADA_GOOGLE);
      const result = await complete.execute({
        ticket: outcome.kind === 'login' ? outcome.ticket : '',
        client,
      });

      expect(result.ok && result.value.kind).toBe('mfa_required');
    });

    it('no vincula sola una cuenta existente con el mismo email', async () => {
      await f.users.save(aUser().withId('u1').withEmail('ada@gmail.com').verified().build());

      expect(await roundTrip(ADA_GOOGLE)).toEqual({
        kind: 'failed',
        intent: 'login',
        code: 'oauth_account_exists',
      });
      expect(await f.oauthIdentities.listByUser('u1')).toEqual([]);
    });

    it('sin email verificado en el proveedor no crea cuenta', async () => {
      expect(await roundTrip({ ...ADA_GOOGLE, emailVerified: false })).toMatchObject({
        code: 'oauth_email_unverified',
      });
      expect(await roundTrip({ ...ADA_GOOGLE, email: null })).toMatchObject({
        code: 'oauth_email_unverified',
      });
    });

    it('una cuenta vinculada pero desactivada no entra', async () => {
      await f.users.save(aUser().withId('u1').verified().withStatus('disabled').build());
      await f.oauthIdentities.add(
        OAuthIdentity.link({
          userId: 'u1',
          provider: 'google',
          subject: 'g-ada',
          email: null,
          createdAt: f.clock.now(),
        }),
      );

      expect(await roundTrip(ADA_GOOGLE)).toMatchObject({ kind: 'failed', code: 'oauth_failed' });
    });
  });

  describe('la vuelta', () => {
    it('sin la cookie del navegador que empezó, falla (CSRF de login)', async () => {
      const started = await startLogin.execute({ provider: 'google', locale: 'es' });
      const state = f.google.lastState();

      const outcome = await callback.execute({
        provider: 'google',
        state,
        code: f.google.approve(state, ADA_GOOGLE),
        error: undefined,
        browserBinding: started.ok ? `${started.value.browserBinding}x` : undefined,
      });

      expect(outcome).toEqual({ kind: 'failed', intent: 'login', code: 'oauth_failed' });
      expect(f.google.exchanges).toEqual([]);
    });

    it('un state solo vale una vez y caduca', async () => {
      const started = await startLogin.execute({ provider: 'google', locale: 'es' });
      const state = f.google.lastState();
      const binding = started.ok ? started.value.browserBinding : '';
      const code = f.google.approve(state, ADA_GOOGLE);
      await callback.execute({
        provider: 'google',
        state,
        code,
        error: undefined,
        browserBinding: binding,
      });

      const replay = await callback.execute({
        provider: 'google',
        state,
        code,
        error: undefined,
        browserBinding: binding,
      });
      expect(replay).toMatchObject({ code: 'oauth_failed' });

      const late = await startLogin.execute({ provider: 'google', locale: 'es' });
      f.clock.advance(OAUTH_FLOW_TTL_MS);
      expect(
        await callback.execute({
          provider: 'google',
          state: f.google.lastState(),
          code: 'cualquiera',
          error: undefined,
          browserBinding: late.ok ? late.value.browserBinding : '',
        }),
      ).toMatchObject({ code: 'oauth_failed' });
    });

    it('si la persona cancela en el proveedor lo dice', async () => {
      const started = await startLogin.execute({ provider: 'google', locale: 'es' });

      expect(
        await callback.execute({
          provider: 'google',
          state: f.google.lastState(),
          code: undefined,
          error: 'access_denied',
          browserBinding: started.ok ? started.value.browserBinding : '',
        }),
      ).toEqual({ kind: 'failed', intent: 'login', code: 'oauth_cancelled' });
    });

    it('un código que el proveedor no acepta falla, y si el proveedor no responde también', async () => {
      const started = await startLogin.execute({ provider: 'google', locale: 'es' });
      expect(
        await callback.execute({
          provider: 'google',
          state: f.google.lastState(),
          code: 'inventado',
          error: undefined,
          browserBinding: started.ok ? started.value.browserBinding : '',
        }),
      ).toMatchObject({ code: 'oauth_failed' });

      f.google.unavailable = true;
      expect(await roundTrip(ADA_GOOGLE)).toMatchObject({ code: 'oauth_unavailable' });
    });
  });

  describe('vincular', () => {
    beforeEach(async () => {
      await f.users.save(aUser().withId('u1').verified().build());
    });

    it('pide la contraseña actual: sin ella no sale hacia el proveedor', async () => {
      const result = await link({ password: 'otra cosa distinta' });

      expect(!result.ok && result.error.code).toBe('invalid_password');
      expect(f.google.requests).toEqual([]);
    });

    it('con la verificación en dos pasos pide además un código', async () => {
      const factor = TotpFactor.enroll({
        userId: 'u1',
        secretCiphertext: f.cipher.encrypt('semilla'),
        now: f.clock.now(),
      });
      factor.confirm(FakeTotp.stepAt(f.clock.now()) - 1, f.clock.now());
      await f.totpFactors.save(factor);

      const without = await link();
      expect(!without.ok && without.error.code).toBe('two_factor_code_required');
      const wrong = await link({ code: '000000' });
      expect(!wrong.ok && wrong.error.code).toBe('invalid_code');
      expect(f.google.requests).toEqual([]);
    });

    it('vincula el proveedor a la cuenta con sesión y avisa por email', async () => {
      const outcome = await roundTrip({ ...ADA_GOOGLE, email: 'otra@gmail.com' }, link());

      expect(outcome).toEqual({ kind: 'linked', provider: 'google' });
      expect((await f.oauthIdentities.findBySubject('google', 'g-ada'))?.userId).toBe('u1');
      expect(f.mailer.sent.map((mail) => mail.kind)).toEqual(['oauth_linked']);
      expect(await new ListOAuthIdentities(f.oauthIdentities).execute({ userId: 'u1' })).toEqual([
        { provider: 'google', email: 'otra@gmail.com', linkedAt: f.clock.now() },
      ]);
    });

    it('no vincula una cuenta del proveedor que ya es de otra persona', async () => {
      await f.users.save(aUser().withId('u2').withEmail('bea@example.com').verified().build());
      await f.oauthIdentities.add(
        OAuthIdentity.link({
          userId: 'u2',
          provider: 'google',
          subject: 'g-ada',
          email: null,
          createdAt: f.clock.now(),
        }),
      );

      expect(await roundTrip(ADA_GOOGLE, link())).toEqual({
        kind: 'failed',
        intent: 'link',
        code: 'oauth_identity_in_use',
      });
    });

    it('si ya está vinculado no empieza otra vez', async () => {
      await roundTrip(ADA_GOOGLE, link());

      const again = await link();

      expect(!again.ok && again.error.code).toBe('oauth_already_linked');
    });

    it('desvincula; desvincular lo que no está da 404', async () => {
      await roundTrip(ADA_GOOGLE, link());
      const unlink = new UnlinkOAuthIdentity(f.oauthIdentities);

      expect((await unlink.execute({ userId: 'u1', provider: 'google' })).ok).toBe(true);
      const again = await unlink.execute({ userId: 'u1', provider: 'google' });
      expect(!again.ok && again.error.code).toBe('oauth_identity_not_found');
      const unknown = await unlink.execute({ userId: 'u1', provider: 'myspace' });
      expect(!unknown.ok && unknown.error.code).toBe('oauth_identity_not_found');
    });
  });
});
