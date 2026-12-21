import { SpyLocation } from '@angular/common/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import { aSession } from '../../core/auth/session.testing';
import { AUTH_PAGE_TESTING, apiBackend, problem } from './auth-page.testing';
import { OAuthCallbackPage } from './oauth-callback.page';

async function setup(fragment: string) {
  // Antes de crear la página: actúa en su constructor. Los tests usan la Location de pega.
  const replaceState = vi.spyOn(SpyLocation.prototype, 'replaceState');
  const navigate = vi.spyOn(Router.prototype, 'navigateByUrl').mockResolvedValue(true);
  await render(OAuthCallbackPage, {
    ...AUTH_PAGE_TESTING,
    providers: [
      ...AUTH_PAGE_TESTING.providers,
      { provide: ActivatedRoute, useValue: { snapshot: { fragment } } },
    ],
  });
  return { backend: apiBackend(), navigate, replaceState };
}

describe('OAuthCallbackPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('canjea el ticket, abre la sesión y borra el ticket de la barra de direcciones', async () => {
    const { backend, navigate, replaceState } = await setup('ticket=ticket-1234567890abcdef');

    expect(replaceState).toHaveBeenCalledWith('/auth/oauth');
    const request = backend.expectOne({ method: 'POST', url: '/api/v1/auth/oauth/complete' });
    expect(request.request.body).toEqual({ ticket: 'ticket-1234567890abcdef' });
    request.flush(aSession());

    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
  });

  it('con verificación en dos pasos manda al login a por el código', async () => {
    const { backend, navigate } = await setup('ticket=ticket-1234567890abcdef');

    backend.expectOne('/api/v1/auth/oauth/complete').flush({
      mfaRequired: true,
      mfaToken: 'mfa-token-1234567890',
      expiresAt: '2026-12-21T10:05:00.000Z',
    });

    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith('/auth/login', {
        state: { mfaToken: 'mfa-token-1234567890' },
      }),
    );
  });

  it('si el ticket ha caducado lo dice y ofrece volver a entrar', async () => {
    const { backend, navigate } = await setup('ticket=ticket-1234567890abcdef');

    const { body, options } = problem(401, 'oauth_ticket_invalid');
    backend.expectOne('/api/v1/auth/oauth/complete').flush(body, options);

    expect(await screen.findByText('El acceso ha caducado. Vuelve a intentarlo.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver a entrar' })).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('explica el error que trae la vuelta, con el enlace según lo que se intentaba', async () => {
    await setup('error=oauth_account_exists&intent=login');

    expect(
      await screen.findByText(
        'Ya hay una cuenta con ese email. Entra con tu contraseña y vincula Google desde Seguridad.',
      ),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver a entrar' })).toBeTruthy();
  });

  it('tras vincular vuelve a Seguridad', async () => {
    const { navigate } = await setup('linked=google');
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/account/security'));
  });

  it('un error al vincular enlaza a Seguridad', async () => {
    await setup('error=oauth_identity_in_use&intent=link');

    expect(
      await screen.findByText(
        'Esa cuenta de Google ya está vinculada a otra cuenta de Gestocolecciones.',
      ),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver a Seguridad' })).toBeTruthy();
  });
});
