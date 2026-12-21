import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../../core/http/api-error';
import { OAuthService, type OAuthIdentity } from '../../data-access/auth/oauth.service';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { LinkedAccountsPanelComponent } from './linked-accounts-panel.component';

const GOOGLE: OAuthIdentity = {
  provider: 'google',
  email: 'ada@gmail.com',
  linkedAt: '2026-12-01T10:00:00.000Z',
};

function fakeService(overrides: Partial<Record<keyof OAuthService, unknown>> = {}) {
  return {
    providers: vi.fn(() => Promise.resolve(['google'])),
    identities: vi.fn(() => Promise.resolve([GOOGLE])),
    startLink: vi.fn(() => Promise.resolve()),
    unlink: vi.fn(() => Promise.resolve()),
    ...overrides,
  };
}

async function submitPassword(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Vincular Google' }));
  await user.type(screen.getByLabelText('Contraseña'), 'mi contraseña');
  await user.click(screen.getByRole('button', { name: 'Continuar con Google' }));
}

async function setup(service = fakeService(), twoFactorEnabled = false) {
  const user = userEvent.setup();
  const { container } = await render(LinkedAccountsPanelComponent, {
    imports: [provideTestingI18n()],
    providers: [{ provide: OAuthService, useValue: service }],
    inputs: { twoFactorEnabled },
  });
  return { user, service, container };
}

describe('LinkedAccountsPanelComponent', () => {
  it('enseña Google vinculado con su email y lo desvincula', async () => {
    const { user, service } = await setup();

    expect(await screen.findByText(/ada@gmail\.com · vinculada el .*2026/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Desvincular Google' }));

    expect(service.unlink).toHaveBeenCalledWith('google');
    expect(await screen.findByText('Cuenta desvinculada.')).toBeTruthy();
    expect(screen.getByText('Sin vincular')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Vincular Google' })).toBeTruthy();
  });

  it('sin vincular, pide la contraseña y sale hacia Google', async () => {
    const { user, service } = await setup(
      fakeService({ identities: vi.fn(() => Promise.resolve([])) }),
    );

    await submitPassword(user);

    expect(service.startLink).toHaveBeenCalledWith('google', 'mi contraseña', undefined);
  });

  it('con verificación en dos pasos no sale sin el código', async () => {
    const { user, service } = await setup(
      fakeService({ identities: vi.fn(() => Promise.resolve([])) }),
      true,
    );

    await submitPassword(user);
    expect(service.startLink).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Código de la app o de recuperación'), '123456');
    await user.type(screen.getByLabelText('Contraseña'), 'x');
    await user.click(screen.getByRole('button', { name: 'Continuar con Google' }));

    expect(service.startLink).toHaveBeenCalledWith('google', 'mi contraseñax', '123456');
  });

  it('avisa si no se puede empezar a vincular', async () => {
    const { user } = await setup(
      fakeService({
        identities: vi.fn(() => Promise.resolve([])),
        startLink: vi.fn(() => Promise.reject(new ApiError(409, 'oauth_already_linked'))),
      }),
    );

    await submitPassword(user);

    expect(await screen.findByText('Ya tienes esa cuenta vinculada.')).toBeTruthy();
  });

  it('sin proveedores configurados no ocupa sitio', async () => {
    const { container } = await setup(fakeService({ providers: vi.fn(() => Promise.resolve([])) }));

    await vi.waitFor(() => expect(container.style.display).toBe('none'));
    expect(screen.queryByRole('heading', { name: 'Cuentas vinculadas' })).toBeNull();
  });

  it('si no carga, permite reintentar', async () => {
    const identities = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(0, 'network_error'))
      .mockResolvedValue([GOOGLE]);
    const { user } = await setup(fakeService({ identities }));

    await user.click(await screen.findByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText(/ada@gmail\.com/)).toBeTruthy();
  });
});
