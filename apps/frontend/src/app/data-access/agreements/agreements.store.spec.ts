import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../api/generated/api-configuration';
import { agreementErrorKeyOf, AgreementsStore } from './agreements.store';

const API = '/api/v1';
const A1 = '01940000-0000-7000-8000-0000000e0001';
const A2 = '01940000-0000-7000-8000-0000000e0002';
const stamp = '2026-12-21T10:00:00.000Z';

const agreementFixture = (id = A1, over: Record<string, unknown> = {}) => ({
  id,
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
  terms: null,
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

const problem = (status: number, code: string) => ({
  type: 'about:blank',
  title: 'x',
  status,
  code,
  instance: '/x',
});

function setup() {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
    ],
  });
  return { store: TestBed.inject(AgreementsStore), http: TestBed.inject(HttpTestingController) };
}

describe('AgreementsStore', () => {
  it('carga la lista, la filtra por estado y pagina', async () => {
    const { store, http } = setup();
    const load = store.load('proposed');
    const req = http.expectOne((r) => r.url === `${API}/me/agreements`);
    expect(req.request.params.get('status')).toBe('proposed');
    req.flush({ items: [agreementFixture()], nextCursor: 'c1' });
    await load;
    expect(store.agreements()?.map((a) => a.id)).toEqual([A1]);

    const more = store.loadMore();
    const next = http.expectOne((r) => r.url === `${API}/me/agreements`);
    expect(next.request.params.get('cursor')).toBe('c1');
    next.flush({ items: [agreementFixture(A2)], nextCursor: null });
    await more;
    expect(store.agreements()?.map((a) => a.id)).toEqual([A1, A2]);
  });

  it('al filtrar conserva la lista anterior y descarta las respuestas atrasadas', async () => {
    const { store, http } = setup();
    const load = store.load(null);
    http
      .expectOne((r) => r.url === `${API}/me/agreements`)
      .flush({ items: [agreementFixture()], nextCursor: null });
    await load;

    const first = store.refresh('accepted');
    const second = store.refresh('rejected');
    expect(store.agreements()?.map((x) => x.id)).toEqual([A1]);
    expect(store.refreshing()).toBe(true);

    const [old, current] = http.match((r) => r.url === `${API}/me/agreements`);
    current.flush({ items: [agreementFixture(A2)], nextCursor: null });
    await second;
    old.flush({ items: [], nextCursor: null });
    await first;
    expect(store.agreements()?.map((x) => x.id)).toEqual([A2]);
    expect(store.refreshing()).toBe(false);
  });

  it('aplica cada transición con la versión vista', async () => {
    const { store, http } = setup();
    const a = agreementFixture() as unknown as Parameters<typeof store.act>[0];
    for (const action of ['accept', 'reject', 'cancel', 'confirm'] as const) {
      const acting = store.act(a, action);
      const req = http.expectOne(`${API}/me/agreements/${A1}/${action}`);
      expect(req.request.body).toEqual({ expectedVersion: 1 });
      req.flush(agreementFixture());
      expect(await acting).toBe(true);
    }
  });

  it('ante un conflicto traduce el error y recarga la lista', async () => {
    const { store, http } = setup();
    const load = store.load(null);
    http
      .expectOne((r) => r.url === `${API}/me/agreements`)
      .flush({ items: [agreementFixture()], nextCursor: null });
    await load;
    const first = store.agreements()?.[0];
    if (!first) throw new Error('setup');

    const acting = store.act(first, 'accept');
    http
      .expectOne(`${API}/me/agreements/${A1}/accept`)
      .flush(problem(409, 'item_unavailable'), { status: 409, statusText: 'Conflict' });
    await Promise.resolve();
    await Promise.resolve();
    http
      .expectOne((r) => r.url === `${API}/me/agreements`)
      .flush({ items: [agreementFixture(A1, { version: 2 })], nextCursor: null });
    expect(await acting).toBe(false);
    expect(store.errorKey()).toBe('agreements.errors.item_unavailable');
    expect(store.agreements()?.[0]?.version).toBe(2);
  });

  it('un error desconocido da el genérico', () => {
    expect(agreementErrorKeyOf(new Error('x'))).toBe('errors.unexpected_error');
  });
});
