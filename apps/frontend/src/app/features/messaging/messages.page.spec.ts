import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { MessagesPage } from './messages.page';

const API = '/api/v1';
const C1 = '01940000-0000-7000-8000-0000000c0001';
const stamp = new Date(Date.now() - 3600 * 1000).toISOString();
const conversation = {
  id: C1,
  with: { handle: 'bob', displayName: 'Bob' },
  lastMessage: { preview: 'hola Ada', mine: false, createdAt: stamp },
  unread: false,
  updatedAt: stamp,
};
const msg = (id: string, mine: boolean, body: string) => ({
  id,
  conversationId: C1,
  mine,
  body,
  createdAt: stamp,
});

async function setup(inputs: { id?: string; to?: string }) {
  await render(MessagesPage, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      provideRouter([]),
    ],
    inputs,
  });
  const http = TestBed.inject(HttpTestingController);
  http
    .expectOne((r) => r.url === `${API}/me/conversations`)
    .flush({ items: [conversation], nextCursor: null, unread: 0 });
  return http;
}

describe('MessagesPage', () => {
  it('sin conversación elegida enseña la lista', async () => {
    await setup({});
    expect(await screen.findByText('Bob')).toBeTruthy();
    expect(screen.getByText('hola Ada')).toBeTruthy();
    expect(screen.getByText('Elige una conversación.')).toBeTruthy();
  });

  it('muestra la conversación, marca lo propio y envía una respuesta', async () => {
    const http = await setup({ id: C1 });
    http
      .expectOne((r) => r.url === `${API}/me/conversations/${C1}/messages`)
      .flush({
        items: [
          msg('01940000-0000-7000-8000-0000000d0002', true, 'Mira https://x.es'),
          msg('01940000-0000-7000-8000-0000000d0001', false, 'hola Ada'),
        ],
        nextCursor: null,
      });
    expect(await screen.findByRole('link', { name: /https:\/\/x\.es/ })).toBeTruthy();

    await userEvent.type(screen.getByLabelText('Mensaje'), 'Hola Bob');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    const req = http.expectOne(`${API}/me/conversations/${C1}/messages`);
    expect(req.request.body).toEqual({ body: 'Hola Bob' });
    req.flush(msg('01940000-0000-7000-8000-0000000d0003', true, 'Hola Bob'));
    expect(await screen.findByText('Hola Bob', { selector: 'app-message-text' })).toBeTruthy();
  });

  it('escribe a una persona nueva y va a la conversación creada', async () => {
    const http = await setup({ to: 'bob' });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    expect(screen.getByText('Nuevo mensaje para @bob')).toBeTruthy();
    await userEvent.type(screen.getByLabelText('Mensaje'), 'Hola');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    const req = http.expectOne(`${API}/me/conversations`);
    expect(req.request.body).toEqual({ handle: 'bob', body: 'Hola' });
    req.flush({ conversation, message: msg('01940000-0000-7000-8000-0000000d0001', true, 'Hola') });
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith(['/messages', C1]));
  });

  it('enseña el motivo cuando el servidor rechaza el mensaje', async () => {
    const http = await setup({ to: 'bob' });
    await userEvent.type(screen.getByLabelText('Mensaje'), 'https://a.es');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    http.expectOne(`${API}/me/conversations`).flush(
      {
        type: 'about:blank',
        title: 'x',
        status: 400,
        code: 'validation_failed',
        instance: '/x',
        errors: [{ path: 'body', code: 'links_not_allowed_yet' }],
      },
      { status: 400, statusText: 'x' },
    );
    expect(
      await screen.findByText('Las cuentas nuevas todavía no pueden enviar enlaces.'),
    ).toBeTruthy();
  });
});
