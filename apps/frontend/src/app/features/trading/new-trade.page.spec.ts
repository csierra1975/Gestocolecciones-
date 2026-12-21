import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { NewTradePage } from './new-trade.page';

const API = '/api/v1';
const WANTED_COLLECTION = '01940000-0000-7000-8000-0000000c00aa';
const WANTED_ITEM = '01940000-0000-7000-8000-0000000b0001';
const MINE = '01940000-0000-7000-8000-0000000c0001';
const MY_ITEM = '01940000-0000-7000-8000-0000000a0001';
const stamp = '2026-12-15T10:00:00.000Z';

const collection = {
  id: MINE,
  name: 'Retro',
  typeId: 'videogames',
  typeVersion: 1,
  description: null,
  currency: 'EUR',
  customFields: [],
  visibility: 'private',
  shareId: '01940000-0000-7000-8000-0000000000f1',
  publishedAt: null,
  version: 1,
  createdAt: stamp,
  updatedAt: stamp,
};

async function setup(inputs: { collection?: string; item?: string }) {
  await render(NewTradePage, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      provideRouter([]),
    ],
    inputs,
  });
  return TestBed.inject(HttpTestingController);
}

describe('NewTradePage', () => {
  it('sin ítem pedido en la dirección no deja proponer', async () => {
    await setup({});
    expect((await screen.findAllByRole('alert')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Proponer' })).toBeNull();
  });

  it('propone ofreciendo un ítem propio en propiedad y vuelve a la lista', async () => {
    const http = await setup({ collection: WANTED_COLLECTION, item: WANTED_ITEM });
    http
      .expectOne(`${API}/public/collections/${WANTED_COLLECTION}/items/${WANTED_ITEM}`)
      .flush({ id: WANTED_ITEM, title: 'Earthbound' });
    http.expectOne(`${API}/collections`).flush({ items: [collection] });
    expect(await screen.findByText(/Quieres: «Earthbound»/)).toBeTruthy();

    await userEvent.selectOptions(screen.getByLabelText('Colección del ítem que ofreces'), MINE);
    const list = http.expectOne((r) => r.url === `${API}/collections/${MINE}/items`);
    expect(list.request.params.get('status')).toBe('owned');
    list.flush({ items: [{ id: MY_ITEM, title: 'Chrono Trigger' }], nextCursor: null });
    await screen.findByRole('option', { name: 'Chrono Trigger' });
    await userEvent.selectOptions(screen.getByLabelText('Ítem que ofreces'), MY_ITEM);
    await userEvent.selectOptions(
      screen.getByLabelText('Colección donde guardarás lo que recibas'),
      MINE,
    );
    await userEvent.type(screen.getByLabelText('Mensaje (opcional)'), 'Te lo cambio');

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await userEvent.click(screen.getByRole('button', { name: 'Proponer' }));
    const req = http.expectOne(`${API}/me/trades`);
    expect(req.request.body).toEqual({
      offeredItemId: MY_ITEM,
      requestedItemId: WANTED_ITEM,
      targetCollectionId: MINE,
      message: 'Te lo cambio',
    });
    req.flush({}, { status: 201, statusText: 'Created' });
    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith(['/trades']);
    });
  });

  it('muestra el motivo si el servidor rechaza la propuesta', async () => {
    const http = await setup({ collection: WANTED_COLLECTION, item: WANTED_ITEM });
    http
      .expectOne(`${API}/public/collections/${WANTED_COLLECTION}/items/${WANTED_ITEM}`)
      .flush({ id: WANTED_ITEM, title: 'Earthbound' });
    http.expectOne(`${API}/collections`).flush({ items: [collection] });
    await userEvent.selectOptions(
      await screen.findByLabelText('Colección del ítem que ofreces'),
      MINE,
    );
    http
      .expectOne((r) => r.url === `${API}/collections/${MINE}/items`)
      .flush({ items: [{ id: MY_ITEM, title: 'Chrono Trigger' }], nextCursor: null });
    await screen.findByRole('option', { name: 'Chrono Trigger' });
    await userEvent.selectOptions(screen.getByLabelText('Ítem que ofreces'), MY_ITEM);
    await userEvent.selectOptions(
      screen.getByLabelText('Colección donde guardarás lo que recibas'),
      MINE,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Proponer' }));
    http.expectOne(`${API}/me/trades`).flush(
      {
        type: 'about:blank',
        title: 'x',
        status: 409,
        code: 'trade_already_open',
        instance: '/x',
      },
      { status: 409, statusText: 'Conflict' },
    );
    expect(
      await screen.findByText('Ya hay una propuesta abierta entre esos dos ítems.'),
    ).toBeTruthy();
  });
});
