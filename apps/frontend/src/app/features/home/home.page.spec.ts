import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { HomePage } from './home.page';

const API = '/api/v1';

async function setup() {
  await render(HomePage, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      provideRouter([]),
    ],
  });
  const http = TestBed.inject(HttpTestingController);
  const get = (path: string) => http.expectOne((r) => r.url === `${API}${path}`);
  return { get };
}

const empty = { items: [], nextCursor: null };

describe('HomePage', () => {
  it('sin sesión enseña la bienvenida, las noticias y el tablón', async () => {
    const { get } = await setup();
    get('/news').flush({
      items: [
        {
          id: 'n1',
          title: 'Nueva edición física',
          summary: 'Resumen',
          url: 'https://example.com/n',
          author: 'Ana',
          source: { id: 's1', name: 'Prensa retro' },
          publishedAt: new Date().toISOString(),
        },
      ],
      nextCursor: null,
    });
    get('/portal').flush(empty);
    get('/challenges').flush({ items: [] });
    get('/board/ads').flush({
      items: [
        { id: 'a1', title: 'Busco cartucho', type: 'buy', createdAt: new Date().toISOString() },
      ],
      nextCursor: null,
    });

    const link = await screen.findByRole('link', { name: 'Nueva edición física' });
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.getByText('Busco cartucho')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Empieza tu colección' })).toBeTruthy();
    expect(screen.queryByText('Recién añadido por la comunidad')).toBeNull();
  });

  it('avisa si no hay nada que enseñar', async () => {
    const { get } = await setup();
    get('/news').flush(empty);
    get('/portal').flush(empty);
    get('/challenges').flush({ items: [] });
    get('/board/ads').flush(empty);
    expect(await screen.findByText(/Todavía no hay nada/)).toBeTruthy();
  });

  it('si un bloque falla, avisa y enseña el resto', async () => {
    const { get } = await setup();
    get('/news').flush('x', { status: 500, statusText: 'Server Error' });
    get('/portal').flush(empty);
    get('/challenges').flush({
      items: [
        {
          id: 'c1',
          title: 'Tu joya más rara',
          phase: 'entries',
          entryCount: 3,
          votingOpensAt: new Date().toISOString(),
        },
      ],
    });
    get('/board/ads').flush(empty);
    expect(await screen.findByRole('link', { name: 'Tu joya más rara' })).toBeTruthy();
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
  });
});
