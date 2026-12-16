import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { AchievementsPage } from './achievements.page';

const API = '/api/v1';
const URL = `${API}/me/achievements`;

const all = [
  { code: 'first_item', earnedAt: '2026-05-01T10:00:00.000Z', hidden: false },
  { code: 'catalog_100', earnedAt: null, hidden: false },
  { code: 'set_completed', earnedAt: null, hidden: false },
  { code: 'first_trade', earnedAt: '2026-05-02T10:00:00.000Z', hidden: true },
  { code: 'trader_10', earnedAt: null, hidden: false },
  { code: 'critic_50', earnedAt: null, hidden: false },
];

async function setup() {
  await render(AchievementsPage, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      provideRouter([]),
    ],
  });
  return TestBed.inject(HttpTestingController);
}

describe('AchievementsPage', () => {
  it('lista los conseguidos y los pendientes con el recuento', async () => {
    const http = await setup();
    http.expectOne(URL).flush({ items: all });
    expect(await screen.findByText('2 de 6 conseguidos')).toBeTruthy();
    expect(screen.getByText('Primera pieza')).toBeTruthy();
    expect(screen.getAllByText('Conseguido')).toHaveLength(2);
    expect(screen.getAllByText('Pendiente')).toHaveLength(4);
    // Solo los conseguidos se pueden ocultar o enseñar.
    expect(screen.getByRole('button', { name: 'Ocultar «Primera pieza» del perfil' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Enseñar «Primer cambio» en el perfil' }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Centenario/ })).toBeNull();
  });

  it('oculta un logro del perfil', async () => {
    const http = await setup();
    http.expectOne(URL).flush({ items: all });
    await userEvent.click(
      await screen.findByRole('button', { name: 'Ocultar «Primera pieza» del perfil' }),
    );
    const put = http.expectOne(`${URL}/first_item`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ hidden: true });
    put.flush({ ...all[0], hidden: true });
    expect(
      await screen.findByRole('button', { name: 'Enseñar «Primera pieza» en el perfil' }),
    ).toBeTruthy();
  });

  it('si no carga, avisa y deja reintentar', async () => {
    const http = await setup();
    http.expectOne(URL).flush(null, { status: 500, statusText: 'Error' });
    expect(await screen.findByText('No se han podido cargar tus logros.')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    http.expectOne(URL).flush({ items: all });
    expect(await screen.findByText('2 de 6 conseguidos')).toBeTruthy();
  });
});
