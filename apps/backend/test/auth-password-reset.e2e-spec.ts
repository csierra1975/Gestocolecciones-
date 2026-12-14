import { aUser } from '../src/modules/identity/testing/user.builder.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const OLD_PHRASE = 'caballo correcto pila grapa';
const NEW_PHRASE = 'una frase nueva bastante larga';

describe('Recuperación de contraseña (e2e)', () => {
  let t: TestApp;

  beforeEach(async () => {
    t = await createTestApp();
    await t.users.save(
      aUser()
        .withId('00000000-0000-7000-8000-000000000001')
        .withEmail('ada@example.com')
        .withPasswordHash(`hashed:${OLD_PHRASE}`)
        .verified()
        .build(),
    );
  });

  afterEach(async () => {
    await t.close();
  });

  const post = (url: string, payload: object) =>
    t.app.inject({ method: 'POST', url: `/api/v1/auth/${url}`, payload });

  it('responde 202 exista o no la cuenta', async () => {
    const known = await post('password/forgot', { email: 'ada@example.com' });
    const unknown = await post('password/forgot', { email: 'nadie@example.com' });

    expect(known.statusCode).toBe(202);
    expect(unknown.statusCode).toBe(202);
    expect(known.body).toBe(unknown.body);
    expect(t.mailer.sent.map((mail) => mail.to)).toEqual(['ada@example.com']);
  });

  it('restablece la contraseña, cierra sesiones y el token no se reutiliza', async () => {
    const login = await post('login', { email: 'ada@example.com', password: OLD_PHRASE });
    expect(login.statusCode).toBe(200);

    await post('password/forgot', { email: 'ada@example.com' });
    const token = t.mailer.lastToken('ada@example.com', 'password_reset');

    const reset = await post('password/reset', { token, password: NEW_PHRASE });
    expect(reset.statusCode).toBe(204);
    expect(t.sessions.all().every((session) => session.revokedReason === 'password_changed')).toBe(
      true,
    );

    const reused = await post('password/reset', { token, password: NEW_PHRASE });
    expect(reused.statusCode).toBe(400);
    expect(reused.json()).toMatchObject({ code: 'invalid_token' });

    expect(
      (await post('login', { email: 'ada@example.com', password: OLD_PHRASE })).statusCode,
    ).toBe(401);
    expect(
      (await post('login', { email: 'ada@example.com', password: NEW_PHRASE })).statusCode,
    ).toBe(200);
  });

  it('valida la contraseña nueva con la política', async () => {
    await post('password/forgot', { email: 'ada@example.com' });
    const token = t.mailer.lastToken('ada@example.com', 'password_reset');

    const res = await post('password/reset', { token, password: 'corta' });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      errors: [{ path: 'password', code: 'password_too_short' }],
    });
  });
});
