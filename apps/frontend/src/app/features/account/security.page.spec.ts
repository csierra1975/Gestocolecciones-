import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { SecurityPage } from './security.page';

const STATUS_URL = '/api/v1/me/two-factor';
const CODES = Array.from(
  { length: 10 },
  (_, index) => `ABCD-EFGH-JK${String(index).padStart(2, '0')}`,
);

async function setup(status = { totpEnabled: false, recoveryCodesRemaining: 0 }) {
  const user = userEvent.setup();
  await render(SecurityPage, {
    imports: [provideTestingI18n()],
    providers: [
      provideRouter([]),
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration('/api/v1'),
    ],
  });
  const backend = TestBed.inject(HttpTestingController);
  backend.expectOne(STATUS_URL).flush(status);
  await screen.findByRole('heading', { name: 'Verificación en dos pasos' });
  return { user, backend };
}

function problem(status: number, code: string) {
  return {
    body: { type: 'about:blank', title: 'Error', status, code },
    options: { status, statusText: 'Error' },
  };
}

describe('SecurityPage', () => {
  it('activa TOTP: contraseña, QR con la clave, código y códigos de recuperación', async () => {
    const { user, backend } = await setup();
    expect(screen.getByText('Desactivada')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Activar' }));
    await user.type(screen.getByLabelText('Contraseña'), 'mi contraseña');
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    const setupRequest = backend.expectOne({
      method: 'POST',
      url: '/api/v1/me/two-factor/totp/setup',
    });
    expect(setupRequest.request.body).toEqual({ password: 'mi contraseña' });
    setupRequest.flush({
      secret: 'JBSWY3DPEHPK3PXP',
      provisioningUri: 'otpauth://totp/Gestocolecciones:ada@example.com?secret=JBSWY3DPEHPK3PXP',
    });

    expect(
      await screen.findByRole('img', {
        name: 'Código QR para añadir Gestocolecciones a tu app de autenticación',
      }),
    ).toBeTruthy();
    expect(screen.getByText('JBSW Y3DP EHPK 3PXP')).toBeTruthy();

    await user.type(screen.getByLabelText('Código de 6 cifras que muestra la app'), '123456');
    await user.click(screen.getByRole('button', { name: 'Activar' }));
    const confirm = backend.expectOne('/api/v1/me/two-factor/totp/confirm');
    expect(confirm.request.body).toEqual({ code: '123456' });
    confirm.flush({ recoveryCodes: CODES });

    expect(await screen.findByText(CODES[0] ?? '')).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(10);
    const download = screen.getByRole('link', { name: 'Descargar' });
    expect(download.getAttribute('href')).toContain(encodeURIComponent(CODES[9] ?? ''));

    await user.click(screen.getByRole('button', { name: 'Ya los he guardado' }));
    const reload = await vi.waitFor(() => backend.expectOne(STATUS_URL));
    reload.flush({ totpEnabled: true, recoveryCodesRemaining: 10 });
    expect(await screen.findByText('Activada')).toBeTruthy();
    expect(screen.queryByText(CODES[0] ?? '')).toBeNull();
  });

  it('una contraseña incorrecta se queda en el paso y lo explica', async () => {
    const { user, backend } = await setup();

    await user.click(screen.getByRole('button', { name: 'Activar' }));
    await user.type(screen.getByLabelText('Contraseña'), 'otra');
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    const { body, options } = problem(400, 'invalid_password');
    backend.expectOne('/api/v1/me/two-factor/totp/setup').flush(body, options);

    expect(await screen.findByText('La contraseña no es correcta.')).toBeTruthy();
    expect(screen.getByLabelText('Contraseña')).toBeTruthy();
  });

  it('con TOTP activo avisa si quedan pocos códigos y permite renovarlos', async () => {
    const { user, backend } = await setup({ totpEnabled: true, recoveryCodesRemaining: 2 });
    expect(screen.getByText('Te quedan 2 códigos de recuperación.')).toBeTruthy();
    expect(screen.getByText(/Te quedan pocos códigos/)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Generar códigos nuevos' }));
    await user.type(screen.getByLabelText('Código de la app o de recuperación'), '654321');
    await user.click(screen.getByRole('button', { name: 'Generar códigos' }));
    backend.expectOne('/api/v1/me/two-factor/recovery-codes').flush({ recoveryCodes: CODES });

    expect(await screen.findByText(CODES[3] ?? '')).toBeTruthy();
  });

  it('desactivar pide un código y vuelve al estado desactivado', async () => {
    const { user, backend } = await setup({ totpEnabled: true, recoveryCodesRemaining: 10 });

    await user.click(screen.getByRole('button', { name: 'Desactivar' }));
    await user.type(screen.getByLabelText('Código de la app o de recuperación'), '000000');
    await user.click(screen.getByRole('button', { name: 'Desactivar' }));
    const { body, options } = problem(400, 'invalid_code');
    backend.expectOne('/api/v1/me/two-factor/totp/disable').flush(JSON.stringify(body), options);
    expect(await screen.findByText(/El código no es válido/)).toBeTruthy();

    await user.type(screen.getByLabelText('Código de la app o de recuperación'), '123456');
    await user.click(screen.getByRole('button', { name: 'Desactivar' }));
    backend
      .expectOne('/api/v1/me/two-factor/totp/disable')
      .flush('', { status: 204, statusText: 'No Content' });
    const reload = await vi.waitFor(() => backend.expectOne(STATUS_URL));
    reload.flush({ totpEnabled: false, recoveryCodesRemaining: 0 });

    expect(await screen.findByText('Desactivada')).toBeTruthy();
  });

  it('si no carga, permite reintentar', async () => {
    const user = userEvent.setup();
    await render(SecurityPage, {
      imports: [provideTestingI18n()],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([problemDetailsInterceptor])),
        provideHttpClientTesting(),
        provideApiConfiguration('/api/v1'),
      ],
    });
    const backend = TestBed.inject(HttpTestingController);
    backend.expectOne(STATUS_URL).flush(null, { status: 500, statusText: 'Error' });

    await user.click(await screen.findByRole('button', { name: 'Reintentar' }));
    backend.expectOne(STATUS_URL).flush({ totpEnabled: false, recoveryCodesRemaining: 0 });

    expect(await screen.findByText('Desactivada')).toBeTruthy();
  });
});
