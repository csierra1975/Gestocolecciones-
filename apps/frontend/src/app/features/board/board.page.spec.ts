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
import { BoardPage } from './board.page';

const API = '/api/v1';
const A1 = '01940000-0000-7000-8000-0000000d0001';
const stamp = new Date(Date.now() - 3600 * 1000).toISOString();

const ad = (over: Record<string, unknown> = {}) => ({
  id: A1,
  type: 'sell',
  status: 'open',
  title: 'Chrono Trigger',
  description: 'Con caja',
  catalogEntryId: null,
  price: { amountMinor: 4500, currency: 'EUR' },
  owner: { handle: 'ada', displayName: null },
  mine: false,
  createdAt: stamp,
  expiresAt: stamp,
  ...over,
});

async function setup(inputs: { mine?: boolean } = {}, signedIn = false) {
  await render(BoardPage, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      provideRouter([]),
    ],
    inputs,
  });
  if (signedIn) TestBed.inject(SessionStore).start(aSession());
  return TestBed.inject(HttpTestingController);
}

describe('BoardPage', () => {
  it('enseña los anuncios con precio y el aviso contra estafas, y sin sesión no ofrece contactar', async () => {
    const http = await setup();
    http
      .expectOne((r) => r.url === `${API}/board/ads`)
      .flush({
        items: [ad(), ad({ id: 'b', type: 'swap', price: null, title: 'Earthbound' })],
        nextCursor: null,
      });
    expect(await screen.findByText('Chrono Trigger')).toBeTruthy();
    expect(screen.getByText(/Cuidado con las estafas/)).toBeTruthy();
    expect(screen.getByText(/45,00/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Contactar por mensaje' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Inicia sesión para publicar' })).toBeTruthy();
  });

  it('con sesión permite contactar por mensaje con quien lo publicó', async () => {
    const http = await setup({}, true);
    http.expectOne((r) => r.url === `${API}/board/ads`).flush({ items: [ad()], nextCursor: null });
    const link = await screen.findByRole('link', { name: 'Contactar por mensaje' });
    expect(link.getAttribute('href')).toBe('/messages?to=ada');
  });

  it('filtra por tipo y texto', async () => {
    const http = await setup();
    http.expectOne((r) => r.url === `${API}/board/ads`).flush({ items: [], nextCursor: null });
    expect(await screen.findByText('No hay anuncios con esos filtros.')).toBeTruthy();
    await userEvent.selectOptions(screen.getByLabelText('Tipo'), 'buy');
    await userEvent.type(screen.getByLabelText('Buscar en el título'), 'chrono');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    const req = http.expectOne((r) => r.url === `${API}/board/ads`);
    expect(req.request.params.get('type')).toBe('buy');
    expect(req.request.params.get('q')).toBe('chrono');
    req.flush({ items: [], nextCursor: null });
  });

  it('al buscar de nuevo conserva los anuncios hasta que llegan los nuevos', async () => {
    const http = await setup();
    http.expectOne((r) => r.url === `${API}/board/ads`).flush({ items: [ad()], nextCursor: null });
    await screen.findByText('Chrono Trigger');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(screen.getByText('Chrono Trigger')).toBeTruthy();
    expect(screen.getByRole('list').getAttribute('aria-busy')).toBe('true');

    http.expectOne((r) => r.url === `${API}/board/ads`).flush({ items: [], nextCursor: null });
    expect(await screen.findByText('No hay anuncios con esos filtros.')).toBeTruthy();
    expect(screen.queryByText('Chrono Trigger')).toBeNull();
  });

  it('en mis anuncios se pueden cerrar y borrar', async () => {
    const http = await setup({ mine: true }, true);
    http
      .expectOne((r) => r.url === `${API}/me/ads`)
      .flush({ items: [ad({ mine: true })], nextCursor: null });
    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar anuncio' }));
    http.expectOne(`${API}/me/ads/${A1}/close`).flush(ad({ mine: true, status: 'closed' }));
    expect(await screen.findByText('Cerrado')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cerrar anuncio' })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Borrar' }));
    http.expectOne(`${API}/me/ads/${A1}`).flush(null, { status: 204, statusText: 'No Content' });
    expect(await screen.findByText('Todavía no has publicado anuncios.')).toBeTruthy();
  });

  it('avisa si no se pueden cargar', async () => {
    const http = await setup();
    http
      .expectOne((r) => r.url === `${API}/board/ads`)
      .flush(
        { type: 'about:blank', title: 'x', status: 500, code: 'internal_error', instance: '/x' },
        { status: 500, statusText: 'Server Error' },
      );
    expect(await screen.findByText('No se han podido cargar los anuncios.')).toBeTruthy();
  });
});
