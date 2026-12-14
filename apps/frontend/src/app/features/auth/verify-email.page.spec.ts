import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { AUTH_PAGE_TESTING, apiBackend, problem } from './auth-page.testing';
import { VerifyEmailPage } from './verify-email.page';

const TOKEN = 'a'.repeat(43);

describe('VerifyEmailPage', () => {
  it('verifica el token del enlace al entrar', async () => {
    await render(VerifyEmailPage, { ...AUTH_PAGE_TESTING, inputs: { token: TOKEN } });

    const request = apiBackend().expectOne({ method: 'POST', url: '/api/v1/auth/verify-email' });
    expect(request.request.body).toEqual({ token: TOKEN });
    expect(screen.getByText('Verificando tu email…')).toBeTruthy();
    request.flush(null, { status: 204, statusText: 'No Content' });

    expect(await screen.findByText(/Email verificado/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toBeTruthy();
  });

  it('con un enlace caducado permite pedir otro', async () => {
    const user = userEvent.setup();
    await render(VerifyEmailPage, { ...AUTH_PAGE_TESTING, inputs: { token: TOKEN } });
    const backend = apiBackend();
    const { body, options } = problem(400, 'invalid_token');
    backend.expectOne('/api/v1/auth/verify-email').flush(body, options);

    expect(await screen.findByText('El enlace no es válido o ha caducado.')).toBeTruthy();
    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.click(screen.getByRole('button', { name: 'Enviar enlace nuevo' }));
    backend
      .expectOne('/api/v1/auth/verify-email/resend')
      .flush(null, { status: 202, statusText: 'Accepted' });

    expect(await screen.findByText(/te hemos enviado un enlace nuevo/)).toBeTruthy();
  });

  it('sin token en la URL no llama a la API', async () => {
    await render(VerifyEmailPage, AUTH_PAGE_TESTING);

    expect(screen.getByText('El enlace no es válido o ha caducado.')).toBeTruthy();
    apiBackend().expectNone('/api/v1/auth/verify-email');
  });
});
