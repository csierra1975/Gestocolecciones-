import { identityFixture, type IdentityFixture } from '../testing/identity-fixture.js';
import { aUser } from '../testing/user.builder.js';
import { ResendEmailVerification } from './resend-email-verification.use-case.js';
import { VerifyEmail } from './verify-email.use-case.js';

describe('VerifyEmail y ResendEmailVerification', () => {
  let f: IdentityFixture;
  let verify: VerifyEmail;
  let resend: ResendEmailVerification;

  beforeEach(async () => {
    f = identityFixture();
    verify = new VerifyEmail(f.tokens, f.users, f.generator, f.clock);
    resend = new ResendEmailVerification(f.users, f.verification);
    await f.users.save(aUser().withId('u1').withEmail('ada@example.com').build());
  });

  const pendingUser = async () => {
    const user = await f.users.findById('u1');
    if (!user) throw new Error('falta el usuario');
    return user;
  };

  it('verifica el email con el token enviado y lo consume', async () => {
    await f.verification.issueFor(await pendingUser());

    const result = await verify.execute({ token: 'token-1' });

    expect(result.ok).toBe(true);
    expect((await pendingUser()).emailVerifiedAt).toEqual(f.clock.now());
    expect(f.tokens.all()[0]?.usedAt).toEqual(f.clock.now());
  });

  it('no acepta el mismo token dos veces', async () => {
    await f.verification.issueFor(await pendingUser());
    await verify.execute({ token: 'token-1' });

    const again = await verify.execute({ token: 'token-1' });

    expect(!again.ok && again.error.code).toBe('invalid_token');
  });

  it('rechaza un token desconocido', async () => {
    const result = await verify.execute({ token: 'inventado' });
    expect(!result.ok && result.error.code).toBe('invalid_token');
  });

  it('rechaza un token caducado', async () => {
    await f.verification.issueFor(await pendingUser());
    f.clock.advance(24 * 60 * 60 * 1000);

    const result = await verify.execute({ token: 'token-1' });

    expect(!result.ok && result.error.code).toBe('invalid_token');
    expect((await pendingUser()).isEmailVerified).toBe(false);
  });

  it('rechaza el token si la cuenta ya no existe', async () => {
    await f.verification.issueFor(aUser().withId('borrado').build());
    const result = await verify.execute({ token: 'token-1' });
    expect(!result.ok && result.error.code).toBe('invalid_token');
  });

  it('el reenvío invalida el enlace anterior', async () => {
    await f.verification.issueFor(await pendingUser());

    expect((await resend.execute({ email: 'ADA@example.com' })).ok).toBe(true);

    expect(f.mailer.lastToken('ada@example.com', 'email_verification')).toBe('token-2');
    expect((await verify.execute({ token: 'token-1' })).ok).toBe(false);
    expect((await verify.execute({ token: 'token-2' })).ok).toBe(true);
  });

  it('el reenvío responde igual si la cuenta no existe o ya está verificada, sin enviar', async () => {
    await f.users.save(aUser().withId('u2').withEmail('grace@example.com').verified().build());

    expect((await resend.execute({ email: 'nadie@example.com' })).ok).toBe(true);
    expect((await resend.execute({ email: 'grace@example.com' })).ok).toBe(true);
    expect(f.mailer.sent).toHaveLength(0);
  });

  it('el reenvío rechaza un email mal formado', async () => {
    const result = await resend.execute({ email: 'no-es-email' });
    expect(!result.ok && result.error.issues[0]?.code).toBe('invalid_email');
  });
});
