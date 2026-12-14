import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { aSession } from '../../core/auth/session.testing';
import { AUTH_PAGE_TESTING, apiBackend, problem, spyNavigation } from './auth-page.testing';
import { LoginPage } from './login.page';

async function setup(returnUrl?: string) {
  const user = userEvent.setup();
  await render(LoginPage, { ...AUTH_PAGE_TESTING, inputs: { returnUrl } });
  return { user, backend: apiBackend(), navigate: spyNavigation() };
}

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Email'), 'ada@example.com');
  await user.type(screen.getByLabelText('Contraseña'), 'correct horse battery');
  await user.click(screen.getByRole('button', { name: 'Entrar' }));
}

describe('LoginPage', () => {
  it('no envía el formulario vacío y marca los campos', async () => {
    const { user, backend } = await setup();

    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(screen.getAllByText('Este campo es obligatorio.')).toHaveLength(2);
    expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('true');
    backend.expectNone('/api/v1/auth/login');
  });

  it('inicia sesión y vuelve a la página que pidió el guard', async () => {
    const { user, backend, navigate } = await setup('/account');

    await fillAndSubmit(user);
    const request = backend.expectOne({ method: 'POST', url: '/api/v1/auth/login' });
    expect(request.request.body).toEqual({
      email: 'ada@example.com',
      password: 'correct horse battery',
    });
    request.flush(aSession());

    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/account'));
  });

  it('ignora una URL de vuelta externa', async () => {
    const { user, backend, navigate } = await setup('//evil.example');

    await fillAndSubmit(user);
    backend.expectOne('/api/v1/auth/login').flush(aSession());

    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
  });

  it('muestra un error genérico si las credenciales no son válidas', async () => {
    const { user, backend, navigate } = await setup();

    await fillAndSubmit(user);
    const { body, options } = problem(401, 'invalid_credentials');
    backend.expectOne('/api/v1/auth/login').flush(body, options);

    expect(await screen.findByText('El email o la contraseña no son correctos.')).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('si la cuenta no está verificada, ofrece reenviar el email', async () => {
    const { user, backend } = await setup();

    await fillAndSubmit(user);
    const { body, options } = problem(403, 'email_not_verified');
    backend.expectOne('/api/v1/auth/login').flush(body, options);
    await user.click(
      await screen.findByRole('button', { name: 'Enviar el email de verificación otra vez' }),
    );

    const resend = backend.expectOne({ method: 'POST', url: '/api/v1/auth/verify-email/resend' });
    expect(resend.request.body).toEqual({ email: 'ada@example.com' });
    resend.flush(null, { status: 202, statusText: 'Accepted' });

    expect(await screen.findByText(/Te lo hemos enviado de nuevo/)).toBeTruthy();
  });

  it('avisa del bloqueo tras demasiados intentos', async () => {
    const { user, backend } = await setup();

    await fillAndSubmit(user);
    const { body, options } = problem(429, 'login_locked');
    backend.expectOne('/api/v1/auth/login').flush(body, options);

    expect(await screen.findByText(/Demasiados intentos fallidos/)).toBeTruthy();
  });
});
