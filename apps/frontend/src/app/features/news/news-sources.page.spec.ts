import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { NewsSourcesPage } from './news-sources.page';

const API = '/api/v1';
const S1 = '01940000-0000-7000-8000-0000000b0001';
const stamp = new Date(Date.now() - 3600 * 1000).toISOString();

const source = (over: Record<string, unknown> = {}) => ({
  id: S1,
  name: 'Prensa retro',
  url: 'https://example.com/rss.xml',
  lastFetchedAt: stamp,
  lastError: null,
  consecutiveFailures: 0,
  createdAt: stamp,
  ...over,
});

async function setup(sources: object[] = [source()]) {
  await render(NewsSourcesPage, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      provideRouter([]),
    ],
  });
  const http = TestBed.inject(HttpTestingController);
  http.expectOne(`${API}/admin/news/sources`).flush({ items: sources });
  return http;
}

describe('NewsSourcesPage', () => {
  it('lista las fuentes con el estado de su última descarga', async () => {
    await setup([
      source(),
      source({ id: 'b', name: 'Rota', lastError: 'feed_timeout', consecutiveFailures: 3 }),
    ]);
    expect(await screen.findByText('Prensa retro')).toBeTruthy();
    expect(screen.getByText(/Última descarga/)).toBeTruthy();
    expect(screen.getByText(/feed_timeout/)).toBeTruthy();
  });

  it('da de alta con un clic una recomendada que aún no está', async () => {
    const http = await setup([source({ url: 'https://www.espinof.com/feedburner.xml' })]);
    await userEvent.click(await screen.findByRole('button', { name: 'Añadir Vandal' }));
    expect(screen.queryByRole('button', { name: 'Añadir Espinof' })).toBeNull();
    const req = http.expectOne({ method: 'POST', url: `${API}/admin/news/sources` });
    expect(req.request.body).toEqual({
      name: 'Vandal',
      url: 'https://vandal.elespanol.com/xml.cgi',
    });
    req.flush(source({ id: 'v', name: 'Vandal', url: 'https://vandal.elespanol.com/xml.cgi' }));
  });

  it('da de alta una fuente y vacía el formulario', async () => {
    const http = await setup([]);
    await userEvent.type(await screen.findByLabelText('Nombre'), 'Vandal');
    await userEvent.type(screen.getByLabelText('Dirección del feed'), 'https://example.com/v.xml');
    await userEvent.click(screen.getByRole('button', { name: 'Añadir fuente' }));
    const req = http.expectOne({ method: 'POST', url: `${API}/admin/news/sources` });
    expect(req.request.body).toEqual({ name: 'Vandal', url: 'https://example.com/v.xml' });
    req.flush(source({ name: 'Vandal', lastFetchedAt: null }));
    expect(await screen.findByText('Vandal')).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Nombre').value).toBe('');
  });

  it('enseña el motivo concreto si la URL se rechaza', async () => {
    const http = await setup([]);
    await userEvent.type(await screen.findByLabelText('Nombre'), 'Mala');
    await userEvent.type(screen.getByLabelText('Dirección del feed'), 'http://example.com/x');
    await userEvent.click(screen.getByRole('button', { name: 'Añadir fuente' }));
    http.expectOne({ method: 'POST', url: `${API}/admin/news/sources` }).flush(
      {
        type: 'x',
        title: 'x',
        status: 400,
        code: 'validation_failed',
        errors: [{ path: 'url', code: 'url_not_https' }],
      },
      {
        status: 400,
        statusText: 'Bad Request',
        headers: { 'content-type': 'application/problem+json' },
      },
    );
    expect(await screen.findByText('La dirección debe empezar por https://.')).toBeTruthy();
  });

  it('descarga ahora y cuenta las noticias nuevas', async () => {
    const http = await setup();
    await userEvent.click(await screen.findByRole('button', { name: 'Descargar ahora' }));
    http
      .expectOne({ method: 'POST', url: `${API}/admin/news/sources/${S1}/refresh` })
      .flush({ source: source({ lastError: 'feed_timeout', consecutiveFailures: 1 }), added: 4 });
    expect(await screen.findByText('Descargado: 4 noticias nuevas.')).toBeTruthy();
    expect(screen.getByText(/feed_timeout/)).toBeTruthy();
  });

  it('borra una fuente', async () => {
    const http = await setup();
    await userEvent.click(await screen.findByRole('button', { name: 'Borrar' }));
    http.expectOne({ method: 'DELETE', url: `${API}/admin/news/sources/${S1}` }).flush(null, {
      status: 204,
      statusText: 'No Content',
    });
    expect(await screen.findByText('Todavía no hay fuentes registradas.')).toBeTruthy();
  });
});
