import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { NotificationPreferencesPage } from './notification-preferences.page';

const API = '/api/v1';
const URL = `${API}/me/notification-preferences`;

async function setup() {
  await render(NotificationPreferencesPage, {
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

describe('NotificationPreferencesPage', () => {
  it('carga las preferencias apagadas y guarda lo que se active', async () => {
    const http = await setup();
    http.expectOne({ method: 'GET', url: URL }).flush({
      emailNewFollower: false,
      emailNewComment: false,
    });
    const follower = await screen.findByLabelText('Cuando alguien me sigue');
    expect((follower as HTMLInputElement).checked).toBe(false);
    await userEvent.click(follower);
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    const put = http.expectOne({ method: 'PUT', url: URL });
    expect(put.request.body).toEqual({ emailNewFollower: true, emailNewComment: false });
    put.flush({ emailNewFollower: true, emailNewComment: false });
    expect(await screen.findByText('Preferencias guardadas.')).toBeTruthy();
  });

  it('avisa si falla guardar o cargar', async () => {
    const http = await setup();
    http.expectOne({ method: 'GET', url: URL }).flush({
      emailNewFollower: false,
      emailNewComment: false,
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Guardar' }));
    http
      .expectOne({ method: 'PUT', url: URL })
      .flush(null, { status: 500, statusText: 'Server Error' });
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
