import { problemDetailsSchema } from '@gestocolecciones/contracts';
import { createTestApp, type TestApp } from './support/test-app.js';

const CORRECT_HORSE = 'caballo correcto pila grapa';

describe('Registro y verificación de email (e2e)', () => {
  let t: TestApp;

  beforeEach(async () => {
    t = await createTestApp();
  });

  afterEach(async () => {
    await t.close();
  });

  const post = (url: string, payload: unknown) =>
    t.app.inject({ method: 'POST', url: `/api/v1/auth/${url}`, payload: payload as object });

  it('registra, envía el enlace y verifica el email', async () => {
    const registered = await post('register', {
      email: 'ada@example.com',
      password: CORRECT_HORSE,
      locale: 'en',
    });
    expect(registered.statusCode).toBe(202);
    expect(registered.body).toBe('');

    const token = t.mailer.lastToken('ada@example.com', 'email_verification');
    expect(t.users.all()[0]?.isEmailVerified).toBe(false);

    const verified = await post('verify-email', { token });
    expect(verified.statusCode).toBe(204);
    expect(t.users.all()[0]?.isEmailVerified).toBe(true);

    const reused = await post('verify-email', { token });
    expect(reused.statusCode).toBe(400);
    expect(reused.json()).toMatchObject({ code: 'invalid_token' });
  });

  it('responde lo mismo si el email ya existe', async () => {
    const first = await post('register', { email: 'ada@example.com', password: CORRECT_HORSE });
    const second = await post('register', { email: 'ADA@example.com', password: CORRECT_HORSE });

    expect(second.statusCode).toBe(first.statusCode);
    expect(second.body).toBe(first.body);
    expect(t.mailer.sent.map((mail) => mail.kind)).toEqual([
      'email_verification',
      'already_registered',
    ]);
  });

  it('devuelve los errores de validación como Problem Details con códigos', async () => {
    const res = await post('register', { email: 'ada@example.com', password: 'corta' });

    expect(res.statusCode).toBe(400);
    const problem = problemDetailsSchema.parse(res.json());
    expect(problem.errors).toEqual([{ path: 'password', code: 'password_too_short' }]);
  });

  it('rechaza propiedades desconocidas como el rol', async () => {
    const res = await post('register', {
      email: 'ada@example.com',
      password: CORRECT_HORSE,
      role: 'admin',
    });
    expect(res.statusCode).toBe(400);
    expect(t.users.all()).toHaveLength(0);
  });

  it('un token de verificación inválido responde invalid_token', async () => {
    const res = await post('verify-email', { token: 'x'.repeat(43) });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ code: 'invalid_token' });
  });

  it('el reenvío responde 202 exista o no la cuenta', async () => {
    await post('register', { email: 'ada@example.com', password: CORRECT_HORSE });

    const known = await post('verify-email/resend', { email: 'ada@example.com' });
    const unknown = await post('verify-email/resend', { email: 'nadie@example.com' });

    expect(known.statusCode).toBe(202);
    expect(unknown.statusCode).toBe(202);
    expect(t.mailer.sent.filter((mail) => mail.kind === 'email_verification')).toHaveLength(2);
  });
});
