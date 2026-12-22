import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { AccessPage } from './access.page';

const API = '/api/v1';
const overview = {
  members: [
    { email: 'ada@example.com', role: 'moderator' },
    { email: 'root@example.com', role: 'superadmin' },
  ],
  history: [],
};

async function setup(totpEnabled = true) {
  await render(AccessPage, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      provideRouter([]),
    ],
  });
  const http = TestBed.inject(HttpTestingController);
  http.expectOne(`${API}/me/two-factor`).flush({ totpEnabled, recoveryCodesRemaining: 0 });
  http.expectOne(`${API}/admin/access`).flush(overview);
  return http;
}

describe('AccessPage', () => {
  it('sin verificación en dos pasos pide activarla y no deja cambiar nada', async () => {
    await setup(false);

    const link = await screen.findByRole('link', { name: 'Activar la verificación en dos pasos' });
    expect(link.getAttribute('href')).toBe('/account/security');
    expect(screen.queryByLabelText('Correo de la persona')).toBeNull();
  });

  it('cambia el rol con el código y no ofrece tocar al súper administrador', async () => {
    const http = await setup();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Cambiar el permiso de ada@example.com' }),
    );
    expect(
      screen.queryByRole('button', { name: 'Cambiar el permiso de root@example.com' }),
    ).toBeNull();
    await userEvent.type(screen.getByLabelText('Código de verificación en dos pasos'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar' }));

    const req = http.expectOne({ method: 'PUT', url: `${API}/admin/access/roles` });
    expect(req.request.body).toEqual({ email: 'ada@example.com', role: 'admin', code: '123456' });
  });
});
