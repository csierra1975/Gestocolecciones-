import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../api/generated/api-configuration';
import { errorKeyOf, MessagingStore } from './messaging.store';

const API = '/api/v1';
const C1 = '01940000-0000-7000-8000-0000000c0001';
const stamp = '2026-12-15T10:00:00.000Z';

const conversation = (id = C1, unread = true) => ({
  id,
  with: { handle: 'bob', displayName: null },
  lastMessage: { preview: 'hola', mine: false, createdAt: stamp },
  unread,
  updatedAt: stamp,
});
const message = (n: number, mine = false, body = `m${String(n)}`) => ({
  id: `01940000-0000-7000-8000-0000000d000${String(n)}`,
  conversationId: C1,
  mine,
  body,
  createdAt: stamp,
});

function setup() {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
    ],
  });
  return { store: TestBed.inject(MessagingStore), http: TestBed.inject(HttpTestingController) };
}

const problem = (status: number, code: string, field?: string) => ({
  type: 'about:blank',
  title: 'x',
  status,
  code,
  instance: '/x',
  ...(field ? { errors: [{ path: 'body', code: field }] } : {}),
});

describe('MessagingStore', () => {
  it('carga y pagina las conversaciones', async () => {
    const { store, http } = setup();
    const load = store.loadConversations();
    http
      .expectOne((r) => r.url === `${API}/me/conversations`)
      .flush({ items: [conversation()], nextCursor: 'c1', unread: 1 });
    await load;
    expect(store.unread()).toBe(1);

    const more = store.loadMoreConversations();
    const req = http.expectOne((r) => r.url === `${API}/me/conversations`);
    expect(req.request.params.get('cursor')).toBe('c1');
    req.flush({
      items: [conversation('01940000-0000-7000-8000-0000000c0002', false)],
      nextCursor: null,
      unread: 1,
    });
    await more;
    expect(store.conversations()).toHaveLength(2);
    await store.loadMoreConversations(); // ya no hay más
    http.verify();
  });

  it('abre una conversación, la marca como leída y deja los mensajes en orden', async () => {
    const { store, http } = setup();
    const load = store.loadConversations();
    http
      .expectOne((r) => r.url === `${API}/me/conversations`)
      .flush({ items: [conversation()], nextCursor: null, unread: 1 });
    await load;

    const open = store.openThread(C1);
    http
      .expectOne((r) => r.url === `${API}/me/conversations/${C1}/messages`)
      .flush({ items: [message(2), message(1)], nextCursor: 'older' });
    await vi.waitFor(() =>
      http
        .expectOne(`${API}/me/conversations/${C1}/read`)
        .flush(null, { status: 204, statusText: '' }),
    );
    await open;
    expect(store.messages()?.map((m) => m.body)).toEqual(['m1', 'm2']);
    expect(store.unread()).toBe(0);
    expect(store.conversations()?.[0]?.unread).toBe(false);

    const older = store.loadOlder();
    const req = http.expectOne((r) => r.url === `${API}/me/conversations/${C1}/messages`);
    expect(req.request.params.get('cursor')).toBe('older');
    req.flush({ items: [message(0)], nextCursor: null });
    await older;
    expect(store.messages()?.map((m) => m.body)).toEqual(['m0', 'm1', 'm2']);
    http.verify();
  });

  it('envía en la conversación abierta y actualiza la lista; un error deja su clave', async () => {
    const { store, http } = setup();
    const load = store.loadConversations();
    http
      .expectOne((r) => r.url === `${API}/me/conversations`)
      .flush({ items: [conversation(C1, false)], nextCursor: null, unread: 0 });
    await load;
    const open = store.openThread(C1);
    http
      .expectOne((r) => r.url === `${API}/me/conversations/${C1}/messages`)
      .flush({ items: [], nextCursor: null });
    await open;

    const sent = store.send('hola');
    const req = http.expectOne(`${API}/me/conversations/${C1}/messages`);
    expect(req.request.body).toEqual({ body: 'hola' });
    req.flush(message(1, true, 'hola'));
    expect(await sent).toBe(true);
    expect(store.messages()).toHaveLength(1);
    expect(store.conversations()?.[0]?.lastMessage).toMatchObject({ preview: 'hola', mine: true });

    const failed = store.send('https://x.es');
    http
      .expectOne(`${API}/me/conversations/${C1}/messages`)
      .flush(problem(400, 'validation_failed', 'links_not_allowed_yet'), {
        status: 400,
        statusText: 'x',
      });
    expect(await failed).toBe(false);
    expect(store.errorKey()).toBe('messages.errors.links_not_allowed_yet');
  });

  it('empieza una conversación nueva y devuelve su id; sin conversación abierta no envía', async () => {
    const { store, http } = setup();
    expect(await store.send('x')).toBe(false);
    const started = store.start('bob', 'hola');
    const req = http.expectOne(`${API}/me/conversations`);
    expect(req.request.body).toEqual({ handle: 'bob', body: 'hola' });
    req.flush({ conversation: conversation(C1, false), message: message(1, true) });
    expect(await started).toBe(C1);
    expect(store.conversations()?.[0]?.id).toBe(C1);

    const failed = store.start('nadie', 'hola');
    http
      .expectOne(`${API}/me/conversations`)
      .flush(problem(404, 'recipient_not_found'), { status: 404, statusText: 'x' });
    expect(await failed).toBeNull();
    expect(store.errorKey()).toBe('messages.errors.recipient_not_found');
    store.clear();
    expect(store.conversations()).toBeNull();
  });

  it('traduce los errores desconocidos a la clave genérica', () => {
    expect(errorKeyOf(new Error('x'))).toBe('errors.unexpected_error');
  });
});
