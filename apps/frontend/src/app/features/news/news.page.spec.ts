import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { SessionStore } from '../../core/auth/session.store';
import { aSession } from '../../core/auth/session.testing';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { NewsPage } from './news.page';

const API = '/api/v1';
const stamp = new Date(Date.now() - 3600 * 1000).toISOString();

const story = (over: Record<string, unknown> = {}) => ({
  id: '01940000-0000-7000-8000-0000000a0001',
  title: 'Nuevo Zelda anunciado',
  summary: 'Resumen en texto plano',
  url: 'https://example.com/zelda',
  source: { id: '01940000-0000-7000-8000-0000000b0001', name: 'Prensa retro' },
  author: 'Ana Pérez',
  publishedAt: stamp,
  ...over,
});

async function setup() {
  await render(NewsPage, {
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

describe('NewsPage', () => {
  it('enseña título, resumen y fuente, y enlaza al original sin referrer y sin nofollow', async () => {
    const http = await setup();
    http.expectOne((r) => r.url === `${API}/news`).flush({ items: [story()], nextCursor: null });
    const link = await screen.findByRole('link', { name: 'Nuevo Zelda anunciado' });
    expect(link.getAttribute('href')).toBe('https://example.com/zelda');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.getByText('Resumen en texto plano')).toBeTruthy();
    expect(screen.getByText(/Prensa retro · Ana Pérez/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Gestionar fuentes' })).toBeNull();
  });

  it('pinta como texto lo que parezca HTML', async () => {
    const http = await setup();
    http
      .expectOne((r) => r.url === `${API}/news`)
      .flush({ items: [story({ summary: '<img src=x onerror=alert(1)>' })], nextCursor: null });
    expect(await screen.findByText('<img src=x onerror=alert(1)>')).toBeTruthy();
    expect(document.querySelector('img[src="x"]')).toBeNull();
  });

  it('carga más con el cursor', async () => {
    const http = await setup();
    http.expectOne((r) => r.url === `${API}/news`).flush({ items: [story()], nextCursor: 'abc' });
    await userEvent.click(await screen.findByRole('button', { name: /Cargar más/i }));
    http
      .expectOne((r) => r.url === `${API}/news` && r.params.get('cursor') === 'abc')
      .flush({ items: [story({ id: 'b', title: 'Otra noticia' })], nextCursor: null });
    expect(await screen.findByText('Otra noticia')).toBeTruthy();
    expect(screen.getByText('Nuevo Zelda anunciado')).toBeTruthy();
  });

  it('avisa si no hay noticias y si falla la carga', async () => {
    const http = await setup();
    http.expectOne((r) => r.url === `${API}/news`).flush({ items: [], nextCursor: null });
    expect(await screen.findByText('Todavía no hay noticias.')).toBeTruthy();
  });

  it('muestra un error si la API falla', async () => {
    const http = await setup();
    http
      .expectOne((r) => r.url === `${API}/news`)
      .flush(
        { type: 'x', title: 'x', status: 500, code: 'internal_error' },
        {
          status: 500,
          statusText: 'Server Error',
          headers: { 'content-type': 'application/problem+json' },
        },
      );
    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('la administración ve el enlace para gestionar las fuentes', async () => {
    const http = await setup();
    TestBed.inject(SessionStore).start(aSession({ user: { ...aSession().user, role: 'admin' } }));
    http.expectOne((r) => r.url === `${API}/news`).flush({ items: [], nextCursor: null });
    expect(await screen.findByRole('link', { name: 'Gestionar fuentes' })).toBeTruthy();
  });
});
