import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../../core/http/api-error';
import { PasskeysService, type Passkey } from '../../data-access/auth/passkeys.service';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { PasskeysPanelComponent } from './passkeys-panel.component';

const PHONE: Passkey = {
  id: 'p1',
  name: 'Móvil',
  deviceType: 'multiDevice',
  backedUp: true,
  createdAt: '2026-12-01T10:00:00.000Z',
  lastUsedAt: null,
};

function fakeService(overrides: Partial<Record<keyof PasskeysService, unknown>> = {}) {
  return {
    supported: () => true,
    list: vi.fn(() => Promise.resolve([PHONE])),
    add: vi.fn(() => Promise.resolve({ ...PHONE, id: 'p2', name: 'Portátil' })),
    remove: vi.fn(() => Promise.resolve()),
    ...overrides,
  };
}

async function setup(service = fakeService(), twoFactorEnabled = false) {
  const user = userEvent.setup();
  await render(PasskeysPanelComponent, {
    imports: [provideTestingI18n()],
    providers: [{ provide: PasskeysService, useValue: service }],
    inputs: { twoFactorEnabled },
  });
  await screen.findByRole('heading', { name: 'Passkeys' });
  return { user, service };
}

describe('PasskeysPanelComponent', () => {
  it('lista las passkeys con su fecha y si se han usado', async () => {
    await setup();

    expect(await screen.findByText('Móvil')).toBeTruthy();
    expect(screen.getByText(/Añadida el .*2026.*sin usar todavía/s)).toBeTruthy();
  });

  it('añade una passkey con la contraseña y el nombre', async () => {
    const { user, service } = await setup();
    await screen.findByText('Móvil');

    await user.click(screen.getByRole('button', { name: 'Añadir una passkey' }));
    await user.type(screen.getByLabelText('Nombre (opcional)'), 'Portátil');
    await user.type(screen.getByLabelText('Contraseña'), 'mi contraseña');
    await user.click(screen.getByRole('button', { name: 'Crear passkey' }));

    expect(service.add).toHaveBeenCalledWith('mi contraseña', 'Portátil', undefined);
    expect(screen.queryByLabelText('Código de la app o de recuperación')).toBeNull();
    expect(await screen.findByText('Portátil')).toBeTruthy();
    expect(screen.getByText(/Passkey añadida/)).toBeTruthy();
  });

  it('con la verificación en dos pasos activa pide también un código', async () => {
    const { user, service } = await setup(fakeService(), true);
    await screen.findByText('Móvil');

    await user.click(screen.getByRole('button', { name: 'Añadir una passkey' }));
    await user.type(screen.getByLabelText('Contraseña'), 'mi contraseña');
    await user.click(screen.getByRole('button', { name: 'Crear passkey' }));
    expect(service.add).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Código de la app o de recuperación'), ' 123456 ');
    await user.click(screen.getByRole('button', { name: 'Crear passkey' }));
    expect(service.add).toHaveBeenCalledWith('mi contraseña', '', '123456');
  });

  it('explica el error si la contraseña no vale', async () => {
    const service = fakeService({
      add: vi.fn(() => Promise.reject(new ApiError(400, 'invalid_password'))),
    });
    const { user } = await setup(service);
    await screen.findByText('Móvil');

    await user.click(screen.getByRole('button', { name: 'Añadir una passkey' }));
    await user.type(screen.getByLabelText('Contraseña'), 'otra');
    await user.click(screen.getByRole('button', { name: 'Crear passkey' }));

    expect(await screen.findByText('La contraseña no es correcta.')).toBeTruthy();
    expect(screen.getByLabelText('Contraseña')).toBeTruthy();
  });

  it('borra una passkey', async () => {
    const { user, service } = await setup();
    await screen.findByText('Móvil');

    await user.click(screen.getByRole('button', { name: 'Borrar Móvil' }));

    expect(service.remove).toHaveBeenCalledWith('p1');
    expect(await screen.findByText('Todavía no has añadido ninguna passkey.')).toBeTruthy();
  });

  it('sin soporte avisa y no ofrece añadir', async () => {
    await setup(fakeService({ supported: () => false, list: () => Promise.resolve([]) }));

    expect(await screen.findByText('Este navegador no permite usar passkeys.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Añadir una passkey' })).toBeNull();
  });
});
