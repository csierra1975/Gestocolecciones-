import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { SessionStore } from '../../core/auth/session.store';
import { aSession } from '../../core/auth/session.testing';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import type { ActivityEntry } from '../../data-access/activity/activity-api.service';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { ActivityPage } from './activity.page';

const API = '/api/v1';
const COLLECTION = '01940000-0000-7000-8000-00000000c001';
const ada = { handle: 'ada_retro', displayName: 'Ada' };

const entry = (overrides: Partial<ActivityEntry> = {}): ActivityEntry => ({
  id: '01940000-0000-7000-8000-0000000e0001',
  type: 'item_added',
  occurredAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
  actor: ada,
  collection: { id: COLLECTION, name: 'Retro PAL' },
  items: [
    { id: '01940000-0000-7000-8000-0000000a0001', title: 'Ico', kind: 'game', platformId: null },
  ],
  itemCount: 1,
  ...overrides,
});

async function setup(source: 'portal' | 'feed', signedIn = false) {
  await render(ActivityPage, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      provideRouter([]),
    ],
    inputs: { source },
  });
  if (signedIn) TestBed.inject(SessionStore).start(aSession());
  return TestBed.inject(HttpTestingController);
}

describe('ActivityPage', () => {
  it('el portal enseña cada novedad con enlaces al perfil, la colección y los ítems', async () => {
    const http = await setup('portal');
    const req = http.expectOne((r) => r.url === `${API}/portal`);
    expect(req.request.params.get('limit')).toBe('20');
    req.flush({
      items: [
        entry({
          items: [
            {
              id: '01940000-0000-7000-8000-0000000a0002',
              title: 'Ico',
              kind: 'game',
              platformId: null,
            },
          ],
          itemCount: 5,
        }),
        entry({
          id: '01940000-0000-7000-8000-0000000e0002',
          type: 'collection_published',
          actor: { handle: 'bob', displayName: null },
          items: [],
          itemCount: 0,
        }),
      ],
      nextCursor: null,
    });

    expect(await screen.findByRole('heading', { level: 1, name: 'Novedades' })).toBeTruthy();
    expect(screen.getByText(/ha añadido 5 ítems a/)).toBeTruthy();
    expect(screen.getByText(/ha compartido la colección/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ada' }).getAttribute('href')).toBe('/u/ada_retro');
    expect(screen.getByRole('link', { name: '@bob' }).getAttribute('href')).toBe('/u/bob');
    expect(screen.getByRole('link', { name: 'Ico' }).getAttribute('href')).toBe(
      `/c/${COLLECTION}/items/01940000-0000-7000-8000-0000000a0002`,
    );
    expect(screen.getByRole('link', { name: 'y 4 más' }).getAttribute('href')).toBe(
      `/c/${COLLECTION}`,
    );
    expect(screen.getAllByText('hace 3 horas')).toHaveLength(2);
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cargar más' })).toBeNull();
  });

  it('un solo ítem se dice en singular', async () => {
    const http = await setup('portal');
    http.expectOne(`${API}/portal?limit=20`).flush({ items: [entry()], nextCursor: null });
    expect(await screen.findByText(/ha añadido un ítem a/)).toBeTruthy();
  });

  it('el feed vacío invita a descubrir gente y carga más páginas', async () => {
    const user = userEvent.setup();
    const http = await setup('feed', true);
    http.expectOne((r) => r.url === `${API}/me/feed`).flush({ items: [], nextCursor: 'next' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Tu feed' })).toBeTruthy();
    expect(screen.getByText('Aquí verás lo que comparte la gente que sigues.')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Descubre coleccionistas en las novedades' }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'A quien sigues' }).getAttribute('href')).toBe('/feed');

    await user.click(screen.getByRole('button', { name: 'Cargar más' }));
    http
      .expectOne((r) => r.url === `${API}/me/feed` && r.params.get('cursor') === 'next')
      .flush({ items: [entry()], nextCursor: null });
    expect(await screen.findByRole('link', { name: 'Ico' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cargar más' })).toBeNull();
  });

  it('si falla cargar más, avisa sin perder lo cargado', async () => {
    const user = userEvent.setup();
    const http = await setup('portal');
    http.expectOne((r) => r.url === `${API}/portal`).flush({ items: [entry()], nextCursor: 'n' });
    await user.click(await screen.findByRole('button', { name: 'Cargar más' }));
    http
      .expectOne((r) => r.params.get('cursor') === 'n')
      .flush({ status: 500, code: 'internal_error' }, { status: 500, statusText: 'Error' });
    expect(
      await screen.findByText(
        'No podemos continuar ahora mismo. Revisa tu conexión e inténtalo de nuevo.',
      ),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ico' })).toBeTruthy();
  });

  it('si falla la carga, deja reintentar', async () => {
    const user = userEvent.setup();
    const http = await setup('portal');
    http
      .expectOne((r) => r.url === `${API}/portal`)
      .flush(
        { type: 'about:blank', title: 'x', status: 429, code: 'too_many_requests' },
        { status: 429, statusText: 'Too many' },
      );
    expect(
      await screen.findByText('Demasiadas peticiones. Espera un poco y vuelve a probar.'),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    http.expectOne((r) => r.url === `${API}/portal`).flush({ items: [], nextCursor: null });
    expect(await screen.findByText(/Todavía no hay novedades/)).toBeTruthy();
  });

  it('un error desconocido muestra el mensaje genérico', async () => {
    const http = await setup('portal');
    http
      .expectOne((r) => r.url === `${API}/portal`)
      .flush(
        { type: 'about:blank', title: 'x', status: 418, code: 'teapot' },
        { status: 418, statusText: 'Teapot' },
      );
    expect(
      await screen.findByText(
        'Lo sentimos, ha habido un problema y ahora mismo no podemos continuar. Inténtalo de nuevo en unos minutos.',
      ),
    ).toBeTruthy();
  });
});
