import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SessionStore } from '../../core/auth/session.store';
import { aSession } from '../../core/auth/session.testing';
import { provideApiConfiguration } from '../api/generated/api-configuration';
import { NotificationsStore } from './notifications.store';

const API = '/api/v1';
const ID1 = '01940000-0000-7000-8000-0000000b0001';
const ID2 = '01940000-0000-7000-8000-0000000b0002';

const notification = (id: string, read = false) => ({
  id,
  type: 'new_follower' as const,
  createdAt: '2026-12-15T10:00:00.000Z',
  read,
  actor: { handle: 'bob', displayName: null },
  collectionId: null,
  itemId: null,
  adId: null,
  adTitle: null,
  achievement: null,
});

/** Un flujo controlable: lo que se empuja llega al lector. */
function fakeStream() {
  const encoder = new TextEncoder();
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start: (c) => {
      controller = c;
    },
  });
  return {
    response: new Response(body, { status: 200 }),
    push: (text: string) => controller.enqueue(encoder.encode(text)),
    end: () => controller.close(),
  };
}

function setup() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideApiConfiguration(API)],
  });
  TestBed.inject(SessionStore).start(aSession());
  return {
    store: TestBed.inject(NotificationsStore),
    http: TestBed.inject(HttpTestingController),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('NotificationsStore', () => {
  it('carga la lista, la pagina y marca como leído', async () => {
    const { store, http } = setup();
    const load = store.load();
    http
      .expectOne((r) => r.url === `${API}/me/notifications`)
      .flush({
        items: [notification(ID1)],
        nextCursor: 'c1',
        unread: 2,
      });
    await load;
    expect(store.items()).toHaveLength(1);
    expect(store.unread()).toBe(2);

    const more = store.loadMore();
    const req = http.expectOne((r) => r.url === `${API}/me/notifications`);
    expect(req.request.params.get('cursor')).toBe('c1');
    req.flush({ items: [notification(ID2)], nextCursor: null, unread: 2 });
    await more;
    expect(store.items()?.map((n) => n.id)).toEqual([ID1, ID2]);

    const read = store.markRead(ID1);
    http
      .expectOne(`${API}/me/notifications/${ID1}/read`)
      .flush(null, { status: 204, statusText: '' });
    await read;
    expect(store.items()?.[0]?.read).toBe(true);
    expect(store.unread()).toBe(1);
    await store.markRead(ID1); // ya leído: no hay petición

    const all = store.markAllRead();
    http.expectOne(`${API}/me/notifications/read`).flush(null, { status: 204, statusText: '' });
    await all;
    expect(store.unread()).toBe(0);
    expect(store.items()?.every((n) => n.read)).toBe(true);
    http.verify();
  });

  it('guarda el código de error si falla la carga', async () => {
    const { store, http } = setup();
    const load = store.load();
    http
      .expectOne((r) => r.url === `${API}/me/notifications`)
      .flush(null, { status: 500, statusText: 'x' });
    await load;
    expect(store.errorCode()).not.toBeNull();
  });

  it('recibe avisos por el flujo con el token, sin duplicados, y se cierra al desconectar', async () => {
    const stream = fakeStream();
    const fetchMock = vi.fn().mockResolvedValue(stream.response);
    vi.stubGlobal('fetch', fetchMock);
    const { store, http } = setup();

    store.connect();
    store.connect(); // idempotente
    http
      .expectOne((r) => r.url === `${API}/me/notifications`)
      .flush({
        items: [],
        nextCursor: null,
        unread: 0,
      });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${API}/me/notifications/stream`);
    expect((init.headers as Record<string, string>)['authorization']).toBe('Bearer access-1');

    const frame = `event: notification\ndata: ${JSON.stringify({ notification: notification(ID1), unread: 1 })}\n\n`;
    stream.push(frame);
    stream.push(frame);
    stream.push('event: notification\ndata: no es json\n\n');
    stream.push('event: notification\ndata: {"notification":{"id":1},"unread":9}\n\n');
    await vi.waitFor(() => expect(store.unread()).toBe(1));
    expect(store.items()).toHaveLength(1);

    store.disconnect();
    expect(store.items()).toBeNull();
    expect(store.unread()).toBe(0);
    http.verify();
  });

  it('reconecta con espera si el flujo falla y recarga la lista al cerrarse', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const first = fakeStream();
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('red'))
      .mockResolvedValueOnce(first.response)
      .mockImplementation(() => new Promise(() => undefined));
    vi.stubGlobal('fetch', fetchMock);
    const { store, http } = setup();

    store.connect();
    http
      .expectOne((r) => r.url === `${API}/me/notifications`)
      .flush({ items: [], nextCursor: null, unread: 0 });
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    first.end();
    await vi.advanceTimersByTimeAsync(0);
    const reload = http.expectOne((r) => r.url === `${API}/me/notifications`);
    reload.flush({ items: [notification(ID2)], nextCursor: null, unread: 1 });
    await vi.advanceTimersByTimeAsync(0);
    expect(store.unread()).toBe(1);

    store.disconnect();
  });

  it('sin token no abre el flujo y espera antes de reintentar', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { store, http } = setup();
    TestBed.inject(SessionStore).clear();
    store.connect();
    http
      .expectOne((r) => r.url === `${API}/me/notifications`)
      .flush({ items: [], nextCursor: null, unread: 0 });
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetchMock).not.toHaveBeenCalled();
    store.disconnect();
  });
});
