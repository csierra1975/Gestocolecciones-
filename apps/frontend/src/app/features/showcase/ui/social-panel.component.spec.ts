import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { SessionStore } from '../../../core/auth/session.store';
import { aSession } from '../../../core/auth/session.testing';
import { problemDetailsInterceptor } from '../../../core/http/problem-details.interceptor';
import { provideApiConfiguration } from '../../../data-access/api/generated/api-configuration';
import { provideTestingI18n } from '../../../shared/testing/i18n.testing';
import { SocialPanelComponent } from './social-panel.component';

const API = '/api/v1';
const ID = '01940000-0000-7000-8000-00000000c001';
const base = `${API}/social/collections/${ID}`;
const iso = () => new Date(Date.now() - 3600 * 1000).toISOString();
const comment = (n: number, handle = 'ada_retro', body = `Comentario ${String(n)}`) => ({
  id: `01940000-0000-7000-8000-0000000c000${String(n)}`,
  author: { handle, displayName: null },
  body,
  createdAt: iso(),
});
const problem = (status: number, code: string, errors?: { path: string; code: string }[]) => ({
  type: 'about:blank',
  title: code,
  status,
  code,
  ...(errors ? { errors } : {}),
});

async function setup(role: 'user' | 'moderator' = 'user', signedIn = true) {
  await render(SocialPanelComponent, {
    imports: [provideTestingI18n()],
    providers: [
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideApiConfiguration(API),
      provideRouter([]),
    ],
    inputs: { kind: 'collections', targetId: ID },
  });
  const http = TestBed.inject(HttpTestingController);
  if (signedIn) {
    const session = aSession();
    TestBed.inject(SessionStore).start({ ...session, user: { ...session.user, role } });
  }
  return http;
}

/** Responde a la carga inicial: me gusta, comentarios y, con sesión, estado propio y perfil. */
async function flushInitial(
  http: HttpTestingController,
  options: {
    comments?: object[];
    next?: string | null;
    liked?: boolean;
    handle?: string | null;
    signedIn?: boolean;
  } = {},
) {
  const { comments = [], next = null, liked = false, handle = 'bob', signedIn = true } = options;
  (await vi.waitFor(() => http.expectOne(`${base}/likes`))).flush({ count: 2 });
  http.expectOne((r) => r.url === `${base}/comments`).flush({ items: comments, nextCursor: next });
  http.expectOne(`${base}/ratings`).flush({ dimensions: [] });
  if (signedIn) {
    (await vi.waitFor(() => http.expectOne(`${base}/rating`))).flush({ ratings: [] });
    (await vi.waitFor(() => http.expectOne(`${base}/like`))).flush({ liked });
    const profile = await vi.waitFor(() => http.expectOne(`${API}/me/profile`));
    if (handle) {
      profile.flush({
        handle,
        displayName: null,
        bio: null,
        country: null,
        userId: 'u',
        memberSince: iso(),
        updatedAt: iso(),
        followers: 0,
        following: 0,
      });
    } else {
      profile.flush(problem(404, 'profile_not_found'), { status: 404, statusText: 'Not found' });
    }
  }
}

describe('SocialPanelComponent', () => {
  it('sin cuenta, enseña lo público e invita a entrar', async () => {
    const http = await setup('user', false);
    await flushInitial(http, {
      comments: [comment(1, 'ada_retro', 'Un **gran** juego')],
      signedIn: false,
    });
    expect(await screen.findByText('2 me gusta')).toBeTruthy();
    expect(screen.getByText('gran').tagName).toBe('STRONG');
    expect(screen.getByRole('link', { name: 'Entra para dar me gusta' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Entra para comentar' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Retirar' })).toBeNull();
    http.verify();
  });

  it('da y quita me gusta y actualiza el contador', async () => {
    const user = userEvent.setup();
    const http = await setup();
    await flushInitial(http);
    const button = await screen.findByRole('button', { name: 'Me gusta' });
    expect(button.getAttribute('aria-pressed')).toBe('false');

    await user.click(button);
    http
      .expectOne((r) => r.method === 'PUT' && r.url === `${base}/like`)
      .flush(null, { status: 204, statusText: 'No Content' });
    (await vi.waitFor(() => http.expectOne(`${base}/likes`))).flush({ count: 3 });
    expect(await screen.findByText('3 me gusta')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Te gusta' }).getAttribute('aria-pressed')).toBe(
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Te gusta' }));
    http
      .expectOne((r) => r.method === 'DELETE' && r.url === `${base}/like`)
      .flush(null, { status: 204, statusText: 'No Content' });
    (await vi.waitFor(() => http.expectOne(`${base}/likes`))).flush({ count: 2 });
    expect(await screen.findByText('2 me gusta')).toBeTruthy();
  });

  it('si falla dar me gusta, lo dice', async () => {
    const user = userEvent.setup();
    const http = await setup();
    await flushInitial(http);
    await user.click(await screen.findByRole('button', { name: 'Me gusta' }));
    http
      .expectOne((r) => r.method === 'PUT')
      .flush(problem(500, 'internal_error'), { status: 500, statusText: 'Error' });
    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('si hay un bloqueo, dice que no se puede interactuar', async () => {
    const user = userEvent.setup();
    const http = await setup();
    await flushInitial(http);
    await user.click(await screen.findByRole('button', { name: 'Me gusta' }));
    http
      .expectOne((r) => r.method === 'PUT')
      .flush(problem(403, 'interaction_not_allowed'), { status: 403, statusText: 'Forbidden' });
    expect((await screen.findByRole('alert')).textContent).toContain(
      'No puedes interactuar con esta persona.',
    );
  });

  it('comenta y el comentario aparece al final', async () => {
    const user = userEvent.setup();
    const http = await setup();
    await flushInitial(http, { comments: [comment(1)] });
    await user.type(await screen.findByLabelText('Escribe un comentario'), 'Mi **opinión**');
    await user.click(screen.getByRole('button', { name: 'Comentar' }));
    const post = http.expectOne((r) => r.method === 'POST' && r.url === `${base}/comments`);
    expect(post.request.body).toEqual({ body: 'Mi **opinión**' });
    post.flush(comment(2, 'bob', 'Mi **opinión**'), { status: 201, statusText: 'Created' });
    expect(await screen.findByText('opinión')).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(
      screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Escribe un comentario' }).value,
    ).toBe('');
  });

  it.each([
    [
      429,
      'too_many_requests',
      undefined,
      'Demasiadas peticiones. Espera un poco y vuelve a probar.',
    ],
    [
      400,
      'validation_failed',
      [{ path: 'body', code: 'comment_empty' }],
      'Escribe algo antes de enviar.',
    ],
    [
      400,
      'validation_failed',
      [{ path: 'body', code: 'comment_too_long' }],
      'El comentario es demasiado largo.',
    ],
    [409, 'profile_required', undefined, 'Crea tu perfil público para poder comentar.'],
    [403, 'interaction_not_allowed', undefined, 'No puedes interactuar con esta persona.'],
    [
      500,
      'internal_error',
      undefined,
      'Lo sentimos, ha habido un problema y ahora mismo no podemos continuar. Inténtalo de nuevo en unos minutos.',
    ],
  ])('si comentar falla con %i %s, lo explica', async (status, code, errors, message) => {
    const user = userEvent.setup();
    const http = await setup();
    await flushInitial(http);
    await user.type(await screen.findByLabelText('Escribe un comentario'), 'hola');
    await user.click(screen.getByRole('button', { name: 'Comentar' }));
    http
      .expectOne((r) => r.method === 'POST')
      .flush(problem(status, code, errors), { status, statusText: 'Error' });
    expect(await screen.findByText(message)).toBeTruthy();
  });

  it('sin perfil, pide crearlo en vez de enseñar el formulario', async () => {
    const http = await setup();
    await flushInitial(http, { handle: null });
    expect(
      await screen.findByRole('link', { name: 'Crea tu perfil público para poder comentar' }),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Escribe un comentario')).toBeNull();
  });

  it('retira sus comentarios, pero no los ajenos', async () => {
    const user = userEvent.setup();
    const http = await setup();
    await flushInitial(http, { comments: [comment(1, 'ada_retro'), comment(2, 'bob')] });
    const buttons = await screen.findAllByRole('button', { name: 'Retirar' });
    expect(buttons).toHaveLength(1);
    await user.click(buttons[0]);
    http
      .expectOne(
        (r) => r.method === 'DELETE' && r.url === `${API}/social/comments/${comment(2).id}`,
      )
      .flush(null, { status: 204, statusText: 'No Content' });
    await vi.waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1));
    expect(within(screen.getByRole('listitem')).getByText('Comentario 1')).toBeTruthy();
  });

  it('quien modera puede retirar cualquier comentario', async () => {
    const http = await setup('moderator');
    await flushInitial(http, { comments: [comment(1, 'ada_retro'), comment(2, 'carol')] });
    expect(await screen.findAllByRole('button', { name: 'Retirar' })).toHaveLength(2);
  });

  it('carga más comentarios y avisa si falla', async () => {
    const user = userEvent.setup();
    const http = await setup('user', false);
    await flushInitial(http, { comments: [comment(1)], next: 'n', signedIn: false });
    await user.click(await screen.findByRole('button', { name: 'Cargar más' }));
    http
      .expectOne((r) => r.params.get('cursor') === 'n')
      .flush({ items: [comment(2)], nextCursor: 'm' });
    expect(await screen.findByText('Comentario 2')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Cargar más' }));
    http
      .expectOne((r) => r.params.get('cursor') === 'm')
      .flush(problem(500, 'internal_error'), { status: 500, statusText: 'Error' });
    expect(
      await screen.findByText(
        'No podemos continuar ahora mismo. Revisa tu conexión e inténtalo de nuevo.',
      ),
    ).toBeTruthy();
  });

  it('si no se pueden cargar los comentarios, avisa', async () => {
    const http = await setup('user', false);
    (await vi.waitFor(() => http.expectOne(`${base}/likes`))).flush(
      problem(500, 'internal_error'),
      { status: 500, statusText: 'Error' },
    );
    http
      .expectOne((r) => r.url === `${base}/comments`)
      .flush(problem(500, 'internal_error'), { status: 500, statusText: 'Error' });
    expect(
      await screen.findByText(
        'No podemos continuar ahora mismo. Revisa tu conexión e inténtalo de nuevo.',
      ),
    ).toBeTruthy();
  });
});
