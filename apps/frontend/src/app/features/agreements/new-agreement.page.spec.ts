import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { NewAgreementPage } from './new-agreement.page';

const API = '/api/v1';
const MINE = '01940000-0000-7000-8000-0000000c0001';
const MY_ITEM = '01940000-0000-7000-8000-0000000a0001';
const LOCKED_ITEM = '01940000-0000-7000-8000-0000000a0002';
const THEIRS = '01940000-0000-7000-8000-0000000c00bb';
const THEIR_ITEM = '01940000-0000-7000-8000-0000000b0001';

async function setup(inputs: Record<string, string>) {
  await render(NewAgreementPage, {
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

const flushMine = async (http: HttpTestingController) => {
  http.expectOne(`${API}/collections`).flush({ items: [{ id: MINE, name: 'Retro' }] });
  await vi.waitFor(() => {
    const list = http.expectOne((r) => r.url === `${API}/collections/${MINE}/items`);
    expect(list.request.params.get('status')).toBe('owned');
    list.flush({
      items: [
        { id: MY_ITEM, title: 'Ico', lockedByAgreementId: null },
        { id: LOCKED_ITEM, title: 'Okami', lockedByAgreementId: 'otro' },
      ],
      nextCursor: null,
    });
  });
};

describe('NewAgreementPage', () => {
  it('registra una venta desde un ítem propio, con precio y envío', async () => {
    const http = await setup({ collection: MINE, item: MY_ITEM });
    await flushMine(http);
    const ico = await screen.findByRole('checkbox', { name: 'Ico' });
    expect((ico as HTMLInputElement).checked).toBe(true);
    // Lo reservado en otro acuerdo no se ofrece.
    expect(screen.queryByRole('checkbox', { name: 'Okami' })).toBeNull();

    await userEvent.type(screen.getByLabelText('Con quién (su nombre de usuario)'), '@bob');
    await userEvent.type(screen.getByLabelText('Importe'), '45');
    await userEvent.click(screen.getByRole('radio', { name: 'Por envío' }));
    await userEvent.type(screen.getByLabelText('Gastos de envío'), '5');
    await userEvent.type(screen.getByLabelText('Datos de envío o de la cita'), 'Correos');

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await userEvent.click(screen.getByRole('button', { name: 'Registrar el acuerdo' }));
    const req = http.expectOne(`${API}/me/agreements`);
    expect(req.request.body).toEqual({
      kind: 'sale',
      counterpartyHandle: 'bob',
      givenItemIds: [MY_ITEM],
      receivedItemIds: [],
      delivery: 'shipping',
      price: { amountMinor: 4500, currency: 'EUR' },
      shippingCost: { amountMinor: 500, currency: 'EUR' },
      shippingPaidBy: 'counterparty',
      shippingDetails: 'Correos',
    });
    req.flush({}, { status: 201, statusText: 'Created' });
    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith(['/agreements']);
    });
  });

  it('desde un ítem público propone un intercambio y muestra el motivo si falla', async () => {
    const http = await setup({ with: 'bob', theirCollection: THEIRS, theirItem: THEIR_ITEM });
    http.expectOne(`${API}/collections`).flush({ items: [{ id: MINE, name: 'Retro' }] });
    await vi.waitFor(() => {
      http
        .expectOne(`${API}/profiles/bob/collections`)
        .flush({ items: [{ id: THEIRS, name: 'De Bob' }], totals: { collections: 1, items: 1 } });
    });
    await vi.waitFor(() => {
      http
        .expectOne((r) => r.url === `${API}/public/collections/${THEIRS}/items`)
        .flush({ items: [{ id: THEIR_ITEM, title: 'Rez', status: 'owned' }], nextCursor: null });
    });
    const rez = await screen.findByRole('checkbox', { name: 'Rez' });
    expect((rez as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole<HTMLInputElement>('radio', { name: /Intercambio/ }).checked).toBe(true);

    await userEvent.selectOptions(
      screen.getByLabelText('Colección', { selector: '#my-collection' }),
      MINE,
    );
    http
      .expectOne((r) => r.url === `${API}/collections/${MINE}/items`)
      .flush({
        items: [{ id: MY_ITEM, title: 'Ico', lockedByAgreementId: null }],
        nextCursor: null,
      });
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Ico' }));
    await userEvent.click(screen.getByRole('button', { name: 'Registrar el acuerdo' }));
    const req = http.expectOne(`${API}/me/agreements`);
    expect(req.request.body).toMatchObject({
      kind: 'exchange',
      givenItemIds: [MY_ITEM],
      receivedItemIds: [THEIR_ITEM],
      delivery: 'in_person',
    });
    req.flush(
      { type: 'about:blank', title: 'x', status: 409, code: 'item_unavailable', instance: '/x' },
      { status: 409, statusText: 'Conflict' },
    );
    expect(await screen.findByText(/Alguno de los ítems ya no está libre/)).toBeTruthy();
  });
});
