import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { App } from './app';
import { aSession } from './core/auth/session.testing';
import { SessionStore } from './core/auth/session.store';
import { provideApiConfiguration } from './data-access/api/generated/api-configuration';
import { provideTestingI18n } from './shared/testing/i18n.testing';

async function setup() {
  await render(App, {
    imports: [provideTestingI18n()],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      provideApiConfiguration('/api/v1'),
    ],
  });
  return { session: TestBed.inject(SessionStore), backend: TestBed.inject(HttpTestingController) };
}

describe('App (cabecera)', () => {
  it('sin sesión ofrece entrar o crear cuenta', async () => {
    const { session } = await setup();
    session.clear();

    expect(await screen.findByRole('link', { name: 'Iniciar sesión' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Crear cuenta' })).toBeTruthy();
  });

  it('con sesión muestra la cuenta y permite cerrarla', async () => {
    const user = userEvent.setup();
    const { session, backend } = await setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    session.start(aSession());

    expect(await screen.findByRole('link', { name: 'ada@example.com' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    backend
      .expectOne({ method: 'POST', url: '/api/v1/auth/logout' })
      .flush(null, { status: 204, statusText: 'No Content' });

    expect(await screen.findByRole('link', { name: 'Iniciar sesión' })).toBeTruthy();
    expect(navigate).toHaveBeenCalledWith('/');
  });
});
