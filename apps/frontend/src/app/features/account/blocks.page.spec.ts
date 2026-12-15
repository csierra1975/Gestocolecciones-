import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { BlocksPage } from './blocks.page';

const API = '/api/v1';

async function setup() {
  await render(BlocksPage, {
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

describe('BlocksPage', () => {
  it('lista a las personas bloqueadas y desbloquea', async () => {
    const http = await setup();
    http
      .expectOne((r) => r.url === `${API}/me/blocks`)
      .flush({ items: [{ handle: 'bob', displayName: 'Bob' }], nextCursor: null });
    expect(await screen.findByText('Bob')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Desbloquear' }));
    http.expectOne(`${API}/profiles/bob/block`).flush(null, { status: 204, statusText: '' });
    expect(await screen.findByText('No has bloqueado a nadie.')).toBeTruthy();
  });

  it('enseña el vacío y avisa si falla', async () => {
    const http = await setup();
    http
      .expectOne((r) => r.url === `${API}/me/blocks`)
      .flush(null, { status: 500, statusText: 'x' });
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
