import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { AUTH_PAGE_TESTING, apiBackend, problem } from './auth-page.testing';
import { ResetPasswordPage } from './reset-password.page';

const TOKEN = 'b'.repeat(43);
const NEW_PHRASE = 'another long phrase';

async function setup(token?: string) {
  const user = userEvent.setup();
  await render(ResetPasswordPage, { ...AUTH_PAGE_TESTING, inputs: { token } });
  return { user, backend: apiBackend() };
}

describe('ResetPasswordPage', () => {
  it('exige que las dos contraseñas coincidan', async () => {
    const { user, backend } = await setup(TOKEN);

    await user.type(screen.getByLabelText('Contraseña nueva'), NEW_PHRASE);
    await user.type(screen.getByLabelText('Repite la contraseña'), `${NEW_PHRASE}!`);
    await user.click(screen.getByRole('button', { name: 'Guardar contraseña' }));

    expect(screen.getByText('Las contraseñas no coinciden.')).toBeTruthy();
    backend.expectNone('/api/v1/auth/password/reset');
  });

  it('cambia la contraseña con el token del enlace', async () => {
    const { user, backend } = await setup(TOKEN);

    await user.type(screen.getByLabelText('Contraseña nueva'), NEW_PHRASE);
    await user.type(screen.getByLabelText('Repite la contraseña'), NEW_PHRASE);
    await user.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    const request = backend.expectOne({ method: 'POST', url: '/api/v1/auth/password/reset' });
    expect(request.request.body).toEqual({ token: TOKEN, password: NEW_PHRASE });
    request.flush(null, { status: 204, statusText: 'No Content' });

    expect(await screen.findByText(/Contraseña cambiada/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toBeTruthy();
  });

  it('si el enlace ha caducado, ofrece pedir otro', async () => {
    const { user, backend } = await setup(TOKEN);

    await user.type(screen.getByLabelText('Contraseña nueva'), NEW_PHRASE);
    await user.type(screen.getByLabelText('Repite la contraseña'), NEW_PHRASE);
    await user.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    const { body, options } = problem(400, 'invalid_token');
    backend.expectOne('/api/v1/auth/password/reset').flush(body, options);

    expect(await screen.findByRole('link', { name: 'Pedir un enlace nuevo' })).toBeTruthy();
    expect(screen.queryByLabelText('Contraseña nueva')).toBeNull();
  });

  it('sin token en la URL no muestra el formulario', async () => {
    await setup();

    expect(screen.getByText('El enlace no es válido o ha caducado.')).toBeTruthy();
    expect(screen.queryByLabelText('Contraseña nueva')).toBeNull();
  });
});
