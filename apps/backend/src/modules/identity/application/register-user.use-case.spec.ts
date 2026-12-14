import { identityFixture, type IdentityFixture } from '../testing/identity-fixture.js';
import { aUser } from '../testing/user.builder.js';
import { RegisterUser } from './register-user.use-case.js';

const CORRECT_HORSE = 'caballo correcto pila grapa';

describe('RegisterUser', () => {
  let f: IdentityFixture;
  let register: RegisterUser;

  beforeEach(() => {
    f = identityFixture();
    register = new RegisterUser(
      f.users,
      f.passwords,
      f.hasher,
      f.verification,
      f.mailer,
      f.ids,
      f.clock,
    );
  });

  it('crea la cuenta sin verificar, con el hash de la contraseña, y envía la verificación', async () => {
    const result = await register.execute({
      email: 'Ada@Example.com',
      password: CORRECT_HORSE,
      locale: 'en',
    });

    expect(result.ok).toBe(true);
    const [user] = f.users.all();
    expect(user?.email.value).toBe('ada@example.com');
    expect(user?.passwordHash).toBe(`hashed:${CORRECT_HORSE}`);
    expect(user?.isEmailVerified).toBe(false);
    expect(user?.locale).toBe('en');
    expect(f.mailer.sent).toEqual([
      { kind: 'email_verification', to: 'ada@example.com', locale: 'en', token: 'token-1' },
    ]);
    expect(f.tokens.all()[0]?.toSnapshot()).toMatchObject({
      userId: user?.id,
      purpose: 'email_verification',
      tokenHash: 'hash(token-1)',
    });
  });

  it('no revela que el email ya existe: responde ok y avisa al titular', async () => {
    await f.users.save(aUser().withEmail('ada@example.com').withLocale('es').build());

    const result = await register.execute({
      email: 'ada@example.com',
      password: CORRECT_HORSE,
      locale: 'en',
    });

    expect(result.ok).toBe(true);
    expect(f.users.all()).toHaveLength(1);
    expect(f.mailer.sent).toEqual([
      { kind: 'already_registered', to: 'ada@example.com', locale: 'es' },
    ]);
  });

  it('calcula el hash aunque el email exista, para no delatarlo por tiempo', async () => {
    await f.users.save(aUser().withEmail('ada@example.com').build());
    const hash = vi.spyOn(f.hasher, 'hash');

    await register.execute({ email: 'ada@example.com', password: CORRECT_HORSE, locale: 'es' });

    expect(hash).toHaveBeenCalledOnce();
  });

  it('trata una carrera por el mismo email como cuenta existente', async () => {
    vi.spyOn(f.users, 'save').mockResolvedValueOnce(false);

    const result = await register.execute({
      email: 'ada@example.com',
      password: CORRECT_HORSE,
      locale: 'es',
    });

    expect(result.ok).toBe(true);
    expect(f.mailer.sent.map((mail) => mail.kind)).toEqual(['already_registered']);
    expect(f.tokens.all()).toHaveLength(0);
  });

  it('rechaza un email no válido', async () => {
    const result = await register.execute({ email: 'no', password: CORRECT_HORSE, locale: 'es' });
    expect(!result.ok && result.error.issues[0]?.code).toBe('invalid_email');
  });

  it('rechaza una contraseña filtrada sin crear la cuenta', async () => {
    const result = await register.execute({
      email: 'ada@example.com',
      password: 'password1234',
      locale: 'es',
    });

    expect(!result.ok && result.error.issues[0]?.code).toBe('password_breached');
    expect(f.users.all()).toHaveLength(0);
    expect(f.mailer.sent).toHaveLength(0);
  });
});
