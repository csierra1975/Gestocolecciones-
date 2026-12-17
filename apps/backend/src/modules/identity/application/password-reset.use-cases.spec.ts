import { identityFixture, type IdentityFixture } from '../testing/identity-fixture.js';
import { aUser } from '../testing/user.builder.js';
import { RequestPasswordReset } from './request-password-reset.use-case.js';
import { ResetPassword } from './reset-password.use-case.js';

const NEW_PHRASE = 'una frase nueva bastante larga';
const client = { userAgent: null, ip: null };

describe('recuperación de contraseña', () => {
  let f: IdentityFixture;
  let request: RequestPasswordReset;
  let reset: ResetPassword;

  beforeEach(async () => {
    f = identityFixture();
    request = new RequestPasswordReset(f.users, f.tokens, f.generator, f.mailer, f.ids, f.clock);
    reset = new ResetPassword(
      f.tokens,
      f.users,
      f.sessions,
      f.passwords,
      f.hasher,
      f.generator,
      f.mailer,
      f.clock,
    );
    await f.users.save(aUser().withId('u1').withEmail('ada@example.com').withLocale('en').build());
  });

  const resetToken = () => f.mailer.lastToken('ada@example.com', 'password_reset');

  describe('RequestPasswordReset', () => {
    it('envía un enlace de un solo uso a una cuenta existente', async () => {
      expect((await request.execute({ email: 'ADA@example.com' })).ok).toBe(true);

      expect(f.mailer.sent).toEqual([
        { kind: 'password_reset', to: 'ada@example.com', locale: 'en', token: 'token-1' },
      ]);
      expect(f.tokens.all()[0]?.toSnapshot()).toMatchObject({
        purpose: 'password_reset',
        tokenHash: 'hash(token-1)',
      });
    });

    it('responde igual sin enviar nada si la cuenta no existe o está desactivada', async () => {
      await f.users.save(
        aUser().withId('u2').withEmail('off@example.com').withStatus('disabled').build(),
      );

      expect((await request.execute({ email: 'nadie@example.com' })).ok).toBe(true);
      expect((await request.execute({ email: 'off@example.com' })).ok).toBe(true);
      expect(f.mailer.sent).toHaveLength(0);
    });

    it('rechaza un email mal formado', async () => {
      const result = await request.execute({ email: 'no-es-email' });
      expect(!result.ok && result.error.issues[0]?.code).toBe('invalid_email');
    });
  });

  describe('ResetPassword', () => {
    it('cambia la contraseña, consume el token, verifica el email y avisa', async () => {
      await request.execute({ email: 'ada@example.com' });

      const result = await reset.execute({ token: resetToken()!, password: NEW_PHRASE });

      expect(result.ok).toBe(true);
      const user = await f.users.findById('u1');
      expect(user?.passwordHash).toBe(`hashed:${NEW_PHRASE}`);
      expect(user?.isEmailVerified).toBe(true);
      expect(f.tokens.all()[0]?.usedAt).toEqual(f.clock.now());
      expect(f.mailer.sent.at(-1)).toMatchObject({ kind: 'password_changed', locale: 'en' });
    });

    it('cierra todas las sesiones abiertas', async () => {
      const user = await f.users.findById('u1');
      await f.sessionIssuer.start(user!, client);
      await f.sessionIssuer.start(user!, client);
      await request.execute({ email: 'ada@example.com' });

      await reset.execute({ token: resetToken()!, password: NEW_PHRASE });

      expect(f.sessions.all().map((session) => session.revokedReason)).toEqual([
        'password_changed',
        'password_changed',
      ]);
    });

    it('el token solo sirve una vez y solo el último enlace es válido', async () => {
      await request.execute({ email: 'ada@example.com' });
      const first = resetToken()!;
      await request.execute({ email: 'ada@example.com' });
      const second = resetToken()!;

      const old = await reset.execute({ token: first, password: NEW_PHRASE });
      expect(!old.ok && old.error.code).toBe('invalid_token');

      expect((await reset.execute({ token: second, password: NEW_PHRASE })).ok).toBe(true);
      const again = await reset.execute({ token: second, password: NEW_PHRASE });
      expect(!again.ok && again.error.code).toBe('invalid_token');
    });

    it('dos restablecimientos simultáneos con el mismo token: solo uno lo gasta', async () => {
      await request.execute({ email: 'ada@example.com' });
      const token = resetToken()!;

      const results = await Promise.all([
        reset.execute({ token, password: NEW_PHRASE }),
        reset.execute({ token, password: `${NEW_PHRASE} otra` }),
      ]);

      expect(results.filter((r) => r.ok)).toHaveLength(1);
    });

    it('el token caduca a los 30 minutos', async () => {
      await request.execute({ email: 'ada@example.com' });
      f.clock.advance(30 * 60 * 1000);

      const result = await reset.execute({ token: resetToken()!, password: NEW_PHRASE });

      expect(!result.ok && result.error.code).toBe('invalid_token');
    });

    it('una contraseña inválida no gasta el token', async () => {
      await request.execute({ email: 'ada@example.com' });

      const weak = await reset.execute({ token: resetToken()!, password: 'password1234' });
      expect(!weak.ok && weak.error.issues[0]?.code).toBe('password_breached');

      expect((await reset.execute({ token: resetToken()!, password: NEW_PHRASE })).ok).toBe(true);
    });

    it('rechaza un token desconocido o de una cuenta desactivada', async () => {
      const unknown = await reset.execute({ token: 'inventado', password: NEW_PHRASE });
      expect(!unknown.ok && unknown.error.code).toBe('invalid_token');

      await request.execute({ email: 'ada@example.com' });
      await f.users.save(
        aUser().withId('u1').withEmail('ada@example.com').withStatus('disabled').build(),
      );
      const disabled = await reset.execute({ token: resetToken()!, password: NEW_PHRASE });
      expect(!disabled.ok && disabled.error.code).toBe('invalid_token');
    });
  });
});
