import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { aSession } from '../../core/auth/session.testing';
import { ApiError } from '../../core/http/api-error';
import { OAuthService } from '../../data-access/auth/oauth.service';
import { PasskeysService } from '../../data-access/auth/passkeys.service';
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

  describe('con verificación en dos pasos', () => {
    const challenge = {
      mfaRequired: true,
      mfaToken: 'mfa-token-1234567890',
      expiresAt: '2026-12-14T10:05:00.000Z',
    };

    async function reachCodeStep() {
      const context = await setup('/collections');
      await fillAndSubmit(context.user);
      context.backend.expectOne('/api/v1/auth/login').flush(challenge);
      await screen.findByLabelText('Código de la app');
      return context;
    }

    it('pide el código y abre la sesión con él', async () => {
      const { user, backend, navigate } = await reachCodeStep();
      expect(screen.getByRole('heading', { name: 'Verificación en dos pasos' })).toBeTruthy();
      expect(navigate).not.toHaveBeenCalled();

      await user.type(screen.getByLabelText('Código de la app'), '123456');
      await user.click(screen.getByRole('button', { name: 'Verificar' }));
      const request = backend.expectOne({ method: 'POST', url: '/api/v1/auth/login/mfa' });
      expect(request.request.body).toEqual({ mfaToken: challenge.mfaToken, code: '123456' });
      request.flush(aSession());

      await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/collections'));
    });

    it('admite un código de recuperación y avisa si el código no vale', async () => {
      const { user, backend } = await reachCodeStep();

      await user.click(screen.getByRole('button', { name: 'Usar un código de recuperación' }));
      await user.type(screen.getByLabelText('Código de recuperación'), 'ABCD-EFGH-JKMN');
      await user.click(screen.getByRole('button', { name: 'Verificar' }));
      const { body, options } = problem(400, 'invalid_code');
      backend.expectOne('/api/v1/auth/login/mfa').flush(body, options);

      expect(await screen.findByText(/El código no es válido/)).toBeTruthy();
      expect(screen.getByLabelText('Código de recuperación')).toBeTruthy();
    });

    it('si el reto caduca, vuelve a pedir la contraseña', async () => {
      const { user, backend } = await reachCodeStep();

      await user.type(screen.getByLabelText('Código de la app'), '123456');
      await user.click(screen.getByRole('button', { name: 'Verificar' }));
      const { body, options } = problem(401, 'mfa_challenge_expired');
      backend.expectOne('/api/v1/auth/login/mfa').flush(body, options);

      expect(await screen.findByText(/Vuelve a escribir tu contraseña/)).toBeTruthy();
      expect(screen.getByLabelText('Contraseña')).toBeTruthy();
    });

    it('«Volver» regresa al formulario de contraseña', async () => {
      const { user } = await reachCodeStep();

      await user.click(screen.getByRole('button', { name: 'Volver' }));

      expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeTruthy();
    });
  });

  describe('con passkey', () => {
    async function setupWithPasskeys(logIn: () => Promise<unknown>) {
      const user = userEvent.setup();
      await render(LoginPage, {
        ...AUTH_PAGE_TESTING,
        providers: [
          ...AUTH_PAGE_TESTING.providers,
          { provide: PasskeysService, useValue: { supported: () => true, logIn } },
        ],
        inputs: { returnUrl: '/collections' },
      });
      return { user, navigate: spyNavigation() };
    }

    it('entra con passkey sin escribir el email', async () => {
      const logIn = vi.fn(() => Promise.resolve(aSession()));
      const { user, navigate } = await setupWithPasskeys(logIn);

      await user.click(screen.getByRole('button', { name: 'Entrar con passkey' }));

      expect(logIn).toHaveBeenCalledOnce();
      await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/collections'));
    });

    it('si la persona cancela, lo dice y no navega', async () => {
      const { user, navigate } = await setupWithPasskeys(() =>
        Promise.reject(new ApiError(0, 'passkey_cancelled')),
      );

      await user.click(screen.getByRole('button', { name: 'Entrar con passkey' }));

      expect(await screen.findByText(/No se ha completado la passkey/)).toBeTruthy();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('sin soporte en el navegador no se ofrece', async () => {
      await setup();
      expect(screen.queryByRole('button', { name: 'Entrar con passkey' })).toBeNull();
    });
  });

  describe('login con Google', () => {
    async function setupWithGoogle(startLogin = vi.fn(() => Promise.resolve())) {
      const user = userEvent.setup();
      await render(LoginPage, {
        ...AUTH_PAGE_TESTING,
        providers: [
          ...AUTH_PAGE_TESTING.providers,
          {
            provide: OAuthService,
            useValue: { providers: () => Promise.resolve(['google']), startLogin },
          },
        ],
      });
      return { user, startLogin };
    }

    it('con Google configurado ofrece entrar con él y sale hacia Google', async () => {
      const { user, startLogin } = await setupWithGoogle();

      await user.click(await screen.findByRole('button', { name: 'Continuar con Google' }));

      expect(startLogin).toHaveBeenCalledWith('google', 'es');
    });

    it('si no se puede empezar, lo dice', async () => {
      const { user } = await setupWithGoogle(
        vi.fn(() => Promise.reject(new ApiError(429, 'too_many_requests'))),
      );

      await user.click(await screen.findByRole('button', { name: 'Continuar con Google' }));

      expect(
        await screen.findByText('Demasiadas peticiones. Espera un poco y vuelve a probar.'),
      ).toBeTruthy();
    });

    it('sin proveedores configurados no hay botón', async () => {
      const { backend } = await setup();
      backend.expectOne('/api/v1/auth/oauth/providers').flush({ providers: [] });

      await vi.waitFor(() =>
        expect(screen.queryByRole('button', { name: 'Continuar con Google' })).toBeNull(),
      );
    });
  });
});
