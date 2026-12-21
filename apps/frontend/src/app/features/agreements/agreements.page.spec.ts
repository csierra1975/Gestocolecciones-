import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { AgreementsPage } from './agreements.page';

const API = '/api/v1';
const A1 = '01940000-0000-7000-8000-0000000e0001';
const stamp = new Date(Date.now() - 3600 * 1000).toISOString();

const agreement = (over: Record<string, unknown> = {}) => ({
  id: A1,
  kind: 'sale',
  status: 'proposed',
  role: 'counterparty',
  proposer: { handle: 'ada', displayName: null },
  counterparty: { handle: 'bob', displayName: null },
  proposerItems: [{ itemId: '01940000-0000-7000-8000-0000000a0001', title: 'Ico' }],
  counterpartyItems: [],
  price: { amountMinor: 4500, currency: 'EUR' },
  pricePaidBy: 'counterparty',
  delivery: 'shipping',
  shippingCost: { amountMinor: 500, currency: 'EUR' },
  shippingPaidBy: 'counterparty',
  shippingDetails: 'Correos certificado',
  terms: 'Con caja y manual',
  confirmedByMe: false,
  confirmedByThem: false,
  version: 1,
  actions: ['accept', 'reject'],
  createdAt: stamp,
  acceptedAt: null,
  fulfilledAt: null,
  updatedAt: stamp,
  ...over,
});

async function setup(items: unknown[]) {
  await render(AgreementsPage, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      provideRouter([]),
    ],
  });
  const http = TestBed.inject(HttpTestingController);
  http.expectOne((r) => r.url === `${API}/me/agreements`).flush({ items, nextCursor: null });
  return http;
}

describe('AgreementsPage', () => {
  it('enseña los términos desde el punto de vista de quien consulta', async () => {
    await setup([agreement()]);
    expect(await screen.findByText('Compraventa con @ada')).toBeTruthy();
    expect(screen.getByText('Entrega @ada')).toBeTruthy();
    expect(screen.getByText('«Ico»')).toBeTruthy();
    expect(screen.getByText('Entrega Tú')).toBeTruthy();
    expect(screen.getByText('Nada')).toBeTruthy();
    expect(screen.getByText(/45,00\s€, lo paga Tú/)).toBeTruthy();
    expect(screen.getByText('Correos certificado')).toBeTruthy();
    expect(screen.getByText('Con caja y manual')).toBeTruthy();
    expect(screen.getByText(/no tiene valor legal/)).toBeTruthy();
  });

  it('solo ofrece las acciones que el servidor permite y las aplica', async () => {
    const http = await setup([agreement()]);
    expect(await screen.findByRole('button', { name: 'Aceptar los términos' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirmar que se cumplió' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Aceptar los términos' }));
    const req = http.expectOne(`${API}/me/agreements/${A1}/accept`);
    expect(req.request.body).toEqual({ expectedVersion: 1 });
    req.flush(agreement({ status: 'accepted', version: 2, actions: ['cancel', 'confirm'] }));
    expect(await screen.findByRole('button', { name: 'Confirmar que se cumplió' })).toBeTruthy();
  });

  it('sin acuerdos invita a registrar uno', async () => {
    await setup([]);
    expect(await screen.findByText('Todavía no tienes acuerdos registrados.')).toBeTruthy();
  });
});
