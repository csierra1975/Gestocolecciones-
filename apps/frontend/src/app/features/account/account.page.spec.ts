import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { aSession } from '../../core/auth/session.testing';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { AccountPage } from './account.page';

async function setup() {
  await render(AccountPage, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration('/api/v1'),
    ],
  });
  return TestBed.inject(HttpTestingController);
}

describe('AccountPage', () => {
  it('muestra un esqueleto mientras carga y después los datos de la cuenta', async () => {
    const backend = await setup();

    expect(screen.getByRole('status', { name: 'Cargando tu cuenta' })).toBeTruthy();
    backend.expectOne('/api/v1/me').flush(aSession().user);

    expect(await screen.findByText('ada@example.com')).toBeTruthy();
    expect(screen.getByText('Usuario')).toBeTruthy();
    expect(screen.getByText('Español')).toBeTruthy();
  });

  it.each([
    ['moderator', 'Moderación'],
    ['superadmin', 'Súper administrador'],
  ] as const)('muestra el nombre del rol %s', async (role, name) => {
    const backend = await setup();

    backend.expectOne('/api/v1/me').flush({ ...aSession().user, role });

    expect(await screen.findByText(name)).toBeTruthy();
  });

  it('si falla, permite reintentar', async () => {
    const user = userEvent.setup();
    const backend = await setup();
    backend.expectOne('/api/v1/me').flush(null, { status: 500, statusText: 'Error' });

    await user.click(await screen.findByRole('button', { name: 'Reintentar' }));
    backend.expectOne('/api/v1/me').flush(aSession().user);

    expect(await screen.findByText('ada@example.com')).toBeTruthy();
  });
});
