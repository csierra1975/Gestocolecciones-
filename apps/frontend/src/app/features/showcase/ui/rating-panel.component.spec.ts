import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { SessionStore } from '../../../core/auth/session.store';
import { aSession } from '../../../core/auth/session.testing';
import { problemDetailsInterceptor } from '../../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../../shared/testing/i18n.testing';
import { RatingPanelComponent } from './rating-panel.component';

const API = '/api/v1';
const ID = '01940000-0000-7000-8000-00000000c001';
const base = `${API}/social/collections/${ID}`;
const summary = (curation: { votes: number; median: number | null }) => ({
  dimensions: [
    { dimension: 'curation', ...curation },
    { dimension: 'presentation', votes: 0, median: null },
    { dimension: 'variety', votes: 0, median: null },
  ],
});
const problem = (status: number, code: string) => ({
  type: 'about:blank',
  title: code,
  status,
  code,
});

async function setup(signedIn = true) {
  await render(RatingPanelComponent, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      provideRouter([]),
    ],
    inputs: { kind: 'collections', targetId: ID },
  });
  if (signedIn) TestBed.inject(SessionStore).start(aSession());
  return TestBed.inject(HttpTestingController);
}

describe('RatingPanelComponent', () => {
  it('sin cuenta, enseña las medianas y los votos que faltan, e invita a entrar', async () => {
    const http = await setup(false);
    http.expectOne(`${base}/ratings`).flush(summary({ votes: 2, median: null }));
    expect(await screen.findByText('Aún sin nota: 2 de 3 votos')).toBeTruthy();
    expect(screen.getByText('Selección')).toBeTruthy();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByRole('link', { name: 'Entra para valorar' })).toBeTruthy();
    http.verify();
  });

  it('enseña la mediana cuando hay votos suficientes', async () => {
    const http = await setup(false);
    http.expectOne(`${base}/ratings`).flush(summary({ votes: 5, median: 3.5 }));
    expect(await screen.findByText('Mediana 3.5 de 5 · 5 votos')).toBeTruthy();
  });

  it('vota, marca su voto y refresca el resumen; también lo quita', async () => {
    const user = userEvent.setup();
    const http = await setup();
    http.expectOne(`${base}/ratings`).flush(summary({ votes: 0, median: null }));
    (await vi.waitFor(() => http.expectOne(`${base}/rating`))).flush({ ratings: [] });
    const [first] = await screen.findAllByRole('radio', { name: '4 de 5' });
    expect(first.getAttribute('aria-checked')).toBe('false');

    await user.click(first);
    const put = http.expectOne((r) => r.method === 'PUT' && r.url === `${base}/rating`);
    expect(put.request.body).toEqual({ dimension: 'curation', value: 4 });
    put.flush(null, { status: 204, statusText: 'No Content' });
    (await vi.waitFor(() => http.expectOne(`${base}/ratings`))).flush(
      summary({ votes: 3, median: 4 }),
    );
    http
      .expectOne((r) => r.method === 'GET' && r.url === `${base}/rating`)
      .flush({
        ratings: [{ dimension: 'curation', value: 4 }],
      });
    expect(await screen.findByText('Mediana 4 de 5 · 3 votos')).toBeTruthy();
    expect(
      (await screen.findAllByRole('radio', { name: '4 de 5' }))[0]?.getAttribute('aria-checked'),
    ).toBe('true');

    await user.click(screen.getByRole('button', { name: 'Quitar mi voto' }));
    http
      .expectOne((r) => r.method === 'DELETE' && r.params.get('dimension') === 'curation')
      .flush(null, { status: 204, statusText: 'No Content' });
    (await vi.waitFor(() => http.expectOne(`${base}/ratings`))).flush(
      summary({ votes: 2, median: null }),
    );
    http.expectOne((r) => r.method === 'GET' && r.url === `${base}/rating`).flush({ ratings: [] });
    expect(await screen.findByText('Aún sin nota: 2 de 3 votos')).toBeTruthy();
  });

  it.each([
    [403, 'cannot_rate_own', 'No puedes valorar lo tuyo.'],
    [429, 'too_many_requests', 'Demasiadas peticiones. Espera un poco y vuelve a probar.'],
    [
      500,
      'internal_error',
      'Lo sentimos, ha habido un problema y ahora mismo no podemos continuar. Inténtalo de nuevo en unos minutos.',
    ],
  ])('si votar falla con %i %s, lo explica', async (status, code, message) => {
    const user = userEvent.setup();
    const http = await setup();
    http.expectOne(`${base}/ratings`).flush(summary({ votes: 0, median: null }));
    (await vi.waitFor(() => http.expectOne(`${base}/rating`))).flush({ ratings: [] });
    await user.click((await screen.findAllByRole('radio', { name: '2 de 5' }))[0]);
    http
      .expectOne((r) => r.method === 'PUT')
      .flush(problem(status, code), { status, statusText: 'Error' });
    expect(await screen.findByText(message)).toBeTruthy();
  });

  it('si no se puede cargar el resumen, avisa', async () => {
    const http = await setup(false);
    http
      .expectOne(`${base}/ratings`)
      .flush(problem(500, 'internal_error'), { status: 500, statusText: 'Error' });
    expect(
      await screen.findByText(
        'Lo sentimos, ha habido un problema y ahora mismo no podemos continuar. Inténtalo de nuevo en unos minutos.',
      ),
    ).toBeTruthy();
  });
});
