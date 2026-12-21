import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { TradesPage } from './trades.page';

const API = '/api/v1';
const T1 = '01940000-0000-7000-8000-0000000f0001';
const COLLECTION = '01940000-0000-7000-8000-0000000c0001';
const stamp = new Date(Date.now() - 3600 * 1000).toISOString();

const trade = (over: Record<string, unknown> = {}) => ({
  id: T1,
  status: 'proposed',
  role: 'receiver',
  with: { handle: 'ada', displayName: null },
  offered: { itemId: '01940000-0000-7000-8000-0000000a0001', title: 'Chrono Trigger' },
  requested: { itemId: '01940000-0000-7000-8000-0000000b0001', title: 'Earthbound' },
  message: 'Te lo cambio',
  confirmedByMe: false,
  confirmedByThem: false,
  version: 1,
  review: null,
  canReview: false,
  actions: ['accept', 'reject'],
  createdAt: stamp,
  updatedAt: stamp,
  ...over,
});

async function setup(items: unknown[]) {
  await render(TradesPage, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      provideRouter([]),
    ],
  });
  const http = TestBed.inject(HttpTestingController);
  http.expectOne((r) => r.url === `${API}/me/trades`).flush({ items, nextCursor: null });
  return http;
}

describe('TradesPage', () => {
  it('enseña lo que das y recibes, quién propone y el mensaje', async () => {
    await setup([trade()]);
    expect(await screen.findByText(/Propuesta de @ada/)).toBeTruthy();
    // Quien recibe la propuesta da lo que le piden y recibe lo que le ofrecen.
    expect(screen.getByText('Das «Earthbound» y recibes «Chrono Trigger».')).toBeTruthy();
    expect(screen.getByText('Te lo cambio')).toBeTruthy();
  });

  it('solo ofrece las acciones que el servidor permite', async () => {
    await setup([trade({ actions: ['cancel'], role: 'proposer' })]);
    expect(await screen.findByRole('button', { name: 'Cancelar' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Aceptar' })).toBeNull();
  });

  it('para aceptar pide la colección y envía la versión vista', async () => {
    const http = await setup([trade()]);
    await userEvent.click(await screen.findByRole('button', { name: 'Aceptar' }));
    http.expectOne(`${API}/collections`).flush({
      items: [
        {
          id: COLLECTION,
          name: 'Retro',
          typeId: 'videogames',
          typeVersion: 1,
          description: null,
          currency: 'EUR',
          customFields: [],
          visibility: 'public',
          shareId: '01940000-0000-7000-8000-0000000000f1',
          publishedAt: null,
          version: 1,
          createdAt: stamp,
          updatedAt: stamp,
        },
      ],
    });
    await screen.findByRole('option', { name: 'Retro' });
    const select = await screen.findByLabelText('¿En qué colección guardarás lo que recibas?');
    await userEvent.selectOptions(select, COLLECTION);
    await userEvent.click(screen.getAllByRole('button', { name: 'Aceptar' })[0]);
    const req = http.expectOne(`${API}/me/trades/${T1}/accept`);
    expect(req.request.body).toEqual({ targetCollectionId: COLLECTION, expectedVersion: 1 });
    req.flush(trade({ status: 'accepted', version: 2, actions: ['cancel', 'confirm'] }));
    expect(await screen.findByRole('button', { name: 'Confirmar intercambio' })).toBeTruthy();
  });

  it('rechaza con un clic y muestra el nuevo estado', async () => {
    const http = await setup([trade()]);
    await userEvent.click(await screen.findByRole('button', { name: 'Rechazar' }));
    const req = http.expectOne(`${API}/me/trades/${T1}/reject`);
    expect(req.request.body).toEqual({ expectedVersion: 1 });
    req.flush(trade({ status: 'rejected', version: 2, actions: [] }));
    expect(await screen.findByText('Rechazados', { selector: 'p-tag *' })).toBeTruthy();
  });

  it('filtra por estado y avisa si no hay nada', async () => {
    const http = await setup([]);
    expect(await screen.findByText(/Todavía no tienes intercambios/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Completados' }));
    const req = http.expectOne((r) => r.url === `${API}/me/trades`);
    expect(req.request.params.get('status')).toBe('completed');
    req.flush({ items: [], nextCursor: null });
  });

  it('enlaza con los mensajes de la otra persona', async () => {
    await setup([trade()]);
    const link = await screen.findByRole('link', { name: 'Hablar por mensaje' });
    expect(link.getAttribute('href')).toBe('/messages?to=ada');
  });

  it('un intercambio completado se valora una vez con nota y comentario', async () => {
    const http = await setup([trade({ status: 'completed', canReview: true, actions: [] })]);
    await userEvent.selectOptions(
      await screen.findByLabelText('Valora a la otra persona'),
      '4 / 5',
    );
    await userEvent.type(screen.getByLabelText(/Comentario/), 'Muy amable');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar valoración' }));
    const req = http.expectOne(`${API}/me/trades/${T1}/review`);
    expect(req.request.body).toEqual({ rating: 4, comment: 'Muy amable' });
    req.flush(
      trade({
        status: 'completed',
        canReview: false,
        review: { rating: 4, comment: 'Muy amable' },
        actions: [],
      }),
    );
    expect(await screen.findByText(/Tu valoración: 4\/5/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Enviar valoración' })).toBeNull();
  });
});
