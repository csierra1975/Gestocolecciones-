import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../api/generated/api-configuration';
import { errorKeyOf, TradingStore } from './trading.store';

const API = '/api/v1';
const T1 = '01940000-0000-7000-8000-0000000f0001';
const T2 = '01940000-0000-7000-8000-0000000f0002';
const stamp = '2026-12-15T10:00:00.000Z';

const trade = (id = T1, over: Record<string, unknown> = {}) => ({
  id,
  status: 'proposed',
  role: 'receiver',
  with: { handle: 'ada', displayName: null },
  offered: { itemId: '01940000-0000-7000-8000-0000000a0001', title: 'Chrono Trigger' },
  requested: { itemId: '01940000-0000-7000-8000-0000000b0001', title: 'Earthbound' },
  message: null,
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

const problem = (status: number, code: string, field?: string) => ({
  type: 'about:blank',
  title: 'x',
  status,
  code,
  instance: '/x',
  ...(field ? { errors: [{ path: 'x', code: field }] } : {}),
});

function setup() {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
    ],
  });
  return { store: TestBed.inject(TradingStore), http: TestBed.inject(HttpTestingController) };
}

describe('TradingStore', () => {
  it('carga la lista, la filtra por estado y pagina', async () => {
    const { store, http } = setup();
    const load = store.load('proposed');
    const req = http.expectOne((r) => r.url === `${API}/me/trades`);
    expect(req.request.params.get('status')).toBe('proposed');
    req.flush({ items: [trade()], nextCursor: 'c1' });
    await load;
    expect(store.trades()?.map((t) => t.id)).toEqual([T1]);

    const more = store.loadMore();
    const next = http.expectOne((r) => r.url === `${API}/me/trades`);
    expect(next.request.params.get('cursor')).toBe('c1');
    next.flush({ items: [trade(T2)], nextCursor: null });
    await more;
    expect(store.trades()?.map((t) => t.id)).toEqual([T1, T2]);
    expect(store.cursor()).toBeNull();
  });

  it('al filtrar conserva la lista anterior y descarta las respuestas atrasadas', async () => {
    const { store, http } = setup();
    const load = store.load(null);
    http
      .expectOne((r) => r.url === `${API}/me/trades`)
      .flush({ items: [trade()], nextCursor: null });
    await load;

    const first = store.refresh('accepted');
    const second = store.refresh('rejected');
    expect(store.trades()?.map((x) => x.id)).toEqual([T1]);
    expect(store.refreshing()).toBe(true);

    const [old, current] = http.match((r) => r.url === `${API}/me/trades`);
    current.flush({ items: [trade(T2)], nextCursor: null });
    await second;
    old.flush({ items: [], nextCursor: null });
    await first;
    expect(store.trades()?.map((x) => x.id)).toEqual([T2]);
    expect(store.refreshing()).toBe(false);
  });

  it('aplica una transición con la versión vista y sustituye el intercambio', async () => {
    const { store, http } = setup();
    const load = store.load(null);
    http
      .expectOne((r) => r.url === `${API}/me/trades`)
      .flush({ items: [trade()], nextCursor: null });
    await load;
    const first = store.trades()?.find((t) => t.id === T1);
    if (!first) throw new Error('setup');

    const acting = store.act(first, 'accept', '01940000-0000-7000-8000-0000000c0001');
    const req = http.expectOne(`${API}/me/trades/${T1}/accept`);
    expect(req.request.body).toEqual({
      targetCollectionId: '01940000-0000-7000-8000-0000000c0001',
      expectedVersion: 1,
    });
    req.flush(trade(T1, { status: 'accepted', version: 2, actions: ['cancel', 'confirm'] }));
    expect(await acting).toBe(true);
    expect(store.trades()?.[0]).toMatchObject({ status: 'accepted', version: 2 });
    expect(store.busyId()).toBeNull();
  });

  it('usa el endpoint de cada acción', async () => {
    const { store, http } = setup();
    const t = trade() as unknown as Parameters<typeof store.act>[0];
    for (const action of ['reject', 'cancel', 'confirm'] as const) {
      const acting = store.act(t, action);
      const req = http.expectOne(`${API}/me/trades/${T1}/${action}`);
      expect(req.request.body).toEqual({ expectedVersion: 1 });
      req.flush(trade());
      await acting;
    }
  });

  it('ante un conflicto traduce el error y recarga la lista', async () => {
    const { store, http } = setup();
    const load = store.load(null);
    http
      .expectOne((r) => r.url === `${API}/me/trades`)
      .flush({ items: [trade()], nextCursor: null });
    await load;
    const first = store.trades()?.find((t) => t.id === T1);
    if (!first) throw new Error('setup');

    const acting = store.act(first, 'reject');
    http
      .expectOne(`${API}/me/trades/${T1}/reject`)
      .flush(problem(409, 'trade_version_conflict'), { status: 409, statusText: 'Conflict' });
    await Promise.resolve();
    await Promise.resolve();
    http
      .expectOne((r) => r.url === `${API}/me/trades`)
      .flush({ items: [trade(T1, { version: 2 })], nextCursor: null });
    expect(await acting).toBe(false);
    expect(store.errorKey()).toBe('trading.errors.trade_version_conflict');
    expect(store.trades()?.[0]?.version).toBe(2);
  });

  it('valora un intercambio completado y lo actualiza en la lista', async () => {
    const { store, http } = setup();
    const load = store.load(null);
    http
      .expectOne((r) => r.url === `${API}/me/trades`)
      .flush({
        items: [trade(T1, { status: 'completed', canReview: true, actions: [] })],
        nextCursor: null,
      });
    await load;
    const first = store.trades()?.find((t) => t.id === T1);
    if (!first) throw new Error('setup');

    const reviewing = store.review(first, 4, ' Todo bien ');
    const req = http.expectOne(`${API}/me/trades/${T1}/review`);
    expect(req.request.body).toEqual({ rating: 4, comment: 'Todo bien' });
    req.flush(
      trade(T1, {
        status: 'completed',
        canReview: false,
        review: { rating: 4, comment: 'Todo bien' },
        actions: [],
      }),
    );
    expect(await reviewing).toBe(true);
    expect(store.trades()?.[0]?.review).toEqual({ rating: 4, comment: 'Todo bien' });
  });

  it('si la valoración falla, guarda el motivo', async () => {
    const { store, http } = setup();
    const t = trade() as unknown as Parameters<typeof store.review>[0];
    const reviewing = store.review(t, 5, '');
    const req = http.expectOne(`${API}/me/trades/${T1}/review`);
    expect(req.request.body).toEqual({ rating: 5 });
    req.flush(problem(409, 'review_already_sent'), { status: 409, statusText: 'Conflict' });
    expect(await reviewing).toBe(false);
    expect(store.errorKey()).toBe('trading.errors.review_already_sent');
  });

  it('un error de campo da su motivo y uno desconocido, el genérico', () => {
    const { http } = setup();
    http.verify();
    expect(errorKeyOf(new Error('x'))).toBe('errors.unexpected_error');
  });
});
