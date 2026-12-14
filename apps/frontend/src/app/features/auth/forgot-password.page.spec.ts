import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { AUTH_PAGE_TESTING, apiBackend, problem } from './auth-page.testing';
import { ForgotPasswordPage } from './forgot-password.page';

describe('ForgotPasswordPage', () => {
  it('pide el enlace y confirma sin revelar si la cuenta existe', async () => {
    const user = userEvent.setup();
    await render(ForgotPasswordPage, AUTH_PAGE_TESTING);

    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.click(screen.getByRole('button', { name: 'Enviar enlace' }));
    const request = apiBackend().expectOne({ method: 'POST', url: '/api/v1/auth/password/forgot' });
    expect(request.request.body).toEqual({ email: 'ada@example.com' });
    request.flush(null, { status: 202, statusText: 'Accepted' });

    expect(await screen.findByText(/Si ada@example.com tiene cuenta/)).toBeTruthy();
  });

  it('avisa si se piden demasiados enlaces', async () => {
    const user = userEvent.setup();
    await render(ForgotPasswordPage, AUTH_PAGE_TESTING);

    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.click(screen.getByRole('button', { name: 'Enviar enlace' }));
    const { body, options } = problem(429, 'too_many_requests');
    apiBackend().expectOne('/api/v1/auth/password/forgot').flush(body, options);

    expect(await screen.findByText(/Demasiadas peticiones/)).toBeTruthy();
  });
});
