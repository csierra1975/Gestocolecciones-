import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { render, screen, waitFor } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { AUTH_PAGE_TESTING, apiBackend, problem } from './auth-page.testing';
import { RegisterPage } from './register.page';

async function setup() {
  const user = userEvent.setup();
  await render(RegisterPage, AUTH_PAGE_TESTING);
  return { user, backend: apiBackend() };
}

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>, password: string) {
  await user.type(screen.getByLabelText('Email'), 'ada@example.com');
  await user.type(screen.getByLabelText('Contraseña nueva'), password);
  await user.click(screen.getByRole('button', { name: 'Crear cuenta' }));
}

describe('RegisterPage', () => {
  it('avisa de una contraseña corta sin llamar a la API', async () => {
    const { user, backend } = await setup();

    await fillAndSubmit(user, 'corta');

    expect(screen.getByText('La contraseña es demasiado corta.')).toBeTruthy();
    backend.expectNone('/api/v1/auth/register');
  });

  it('lleva el foco al primer campo con error', async () => {
    const { user } = await setup();

    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }));

    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByLabelText('Contraseña nueva'));
    });
  });

  it('registra con el idioma activo y pide revisar el correo', async () => {
    const { user, backend } = await setup();
    TestBed.inject(TranslocoService).setActiveLang('en');

    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('New password'), 'correct horse battery');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    const request = backend.expectOne({ method: 'POST', url: '/api/v1/auth/register' });
    expect(request.request.body).toEqual({
      email: 'ada@example.com',
      password: 'correct horse battery',
      locale: 'en',
    });
    request.flush(null, { status: 202, statusText: 'Accepted' });

    expect(await screen.findByText(/Check your inbox/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Create account' })).toBeNull();
  });

  it('muestra bajo el campo el error de contraseña filtrada que devuelve el backend', async () => {
    const { user, backend } = await setup();

    await fillAndSubmit(user, 'password1234');
    const { body, options } = problem(400, 'validation_failed', [
      { path: 'password', code: 'password_breached' },
    ]);
    backend.expectOne('/api/v1/auth/register').flush(body, options);

    expect(await screen.findByText(/aparece en filtraciones conocidas/)).toBeTruthy();
    expect(screen.getByText('Revisa los campos marcados.')).toBeTruthy();
  });
});
