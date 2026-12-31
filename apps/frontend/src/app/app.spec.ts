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
      provideRouter([{ path: '**', children: [] }]),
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

    await user.click(await screen.findByRole('button', { name: 'Cuenta' }));
    expect(screen.getByRole('link', { name: 'Mi cuenta' })).toBeTruthy();
    expect(screen.getByText('ada@example.com')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    backend
      .expectOne({ method: 'POST', url: '/api/v1/auth/logout' })
      .flush(null, { status: 204, statusText: 'No Content' });

    expect(await screen.findByRole('link', { name: 'Iniciar sesión' })).toBeTruthy();
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('despliega un grupo y lo cierra con Escape, devolviendo el foco', async () => {
    const user = userEvent.setup();
    const { session } = await setup();
    session.start(aSession());

    const deals = await screen.findByRole('button', { name: 'Tratos' });
    await user.click(deals);
    expect(deals.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('link', { name: 'Préstamos' }).getAttribute('href')).toBe('/loans');

    await user.click(screen.getByRole('link', { name: 'Préstamos' }));
    expect(document.activeElement).toBe(deals);

    await user.click(deals);
    // Safari no da el foco al botón pulsado: Escape tiene que valer igual.
    deals.blur();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('link', { name: 'Préstamos' })).toBeNull();
    expect(document.activeElement).toBe(deals);
  });
});
