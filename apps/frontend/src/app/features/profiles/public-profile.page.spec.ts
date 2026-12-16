import { TestBed } from '@angular/core/testing';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { SessionStore } from '../../core/auth/session.store';
import { aSession } from '../../core/auth/session.testing';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import {
  httpTestingProviders,
  problemBody as problem,
  TEST_API as API,
  testBackend as backend,
} from './profiles.testing';
import { PublicProfilePage } from './public-profile.page';

async function setup(handle: string) {
  await render(PublicProfilePage, {
    imports: [provideTestingI18n()],
    providers: httpTestingProviders(),
    inputs: { handle },
  });
  return backend();
}

describe('PublicProfilePage', () => {
  it('enseña la reputación como intercambiadora si la hay', async () => {
    const http = await setup('ada_retro');
    http.expectOne(`${API}/profiles/ada_retro`).flush({
      handle: 'ada_retro',
      displayName: 'Ada',
      bio: null,
      country: null,
      memberSince: '2026-03-01T10:00:00.000Z',
      followers: 0,
      following: 0,
    });
    (await vi.waitFor(() => http.expectOne(`${API}/profiles/ada_retro/reputation`))).flush({
      handle: 'ada_retro',
      level: 'trusted',
      completedTrades: 3,
      reviewCount: 2,
      averageRating: 4.5,
      memberSince: '2026-03-01T10:00:00.000Z',
    });
    expect(await screen.findByText('3 intercambios completados')).toBeTruthy();
    expect(screen.getByText('De confianza')).toBeTruthy();
    expect(screen.getByText('Valoración media 4.5/5 (2)')).toBeTruthy();
  });

  it('enseña las insignias que la persona muestra', async () => {
    const http = await setup('ada_retro');
    http.expectOne(`${API}/profiles/ada_retro`).flush({
      handle: 'ada_retro',
      displayName: 'Ada',
      bio: null,
      country: null,
      memberSince: '2026-03-01T10:00:00.000Z',
      followers: 0,
      following: 0,
    });
    (await vi.waitFor(() => http.expectOne(`${API}/profiles/ada_retro/achievements`))).flush({
      items: [{ code: 'first_trade', earnedAt: '2026-05-01T10:00:00.000Z' }],
    });
    expect(await screen.findByRole('heading', { name: 'Insignias' })).toBeTruthy();
    expect(screen.getByText('Primer cambio')).toBeTruthy();
    expect(screen.getByText('Completar el primer intercambio')).toBeTruthy();
  });

  it('enseña nombre, alias, biografía, país y antigüedad', async () => {
    const http = await setup('ada_retro');
    http.expectOne(`${API}/profiles/ada_retro`).flush({
      handle: 'ada_retro',
      displayName: 'Ada',
      bio: 'Coleccionista de PS2',
      country: 'ES',
      memberSince: '2026-03-01T10:00:00.000Z',
      followers: 3,
      following: 1,
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Ada' })).toBeTruthy();
    expect(screen.getByText('@ada_retro')).toBeTruthy();
    expect(screen.getByText('Coleccionista de PS2')).toBeTruthy();
    expect(screen.getByText('España')).toBeTruthy();
    expect(screen.getByText(/marzo de 2026/)).toBeTruthy();
  });

  it('lista sus colecciones públicas con los contadores', async () => {
    const http = await setup('ada_retro');
    http.expectOne(`${API}/profiles/ada_retro`).flush({
      handle: 'ada_retro',
      displayName: 'Ada',
      bio: null,
      country: null,
      memberSince: '2026-03-01T10:00:00.000Z',
      followers: 3,
      following: 1,
    });
    (await vi.waitFor(() => http.expectOne(`${API}/profiles/ada_retro/collections`))).flush({
      items: [
        {
          id: '01940000-0000-7000-8000-00000000c001',
          typeId: 'videogames',
          name: 'Retro PAL',
          description: 'Sexta generación',
          itemCount: 12,
          publishedAt: '2026-12-01T10:00:00.000Z',
        },
      ],
      totals: { collections: 1, items: 12 },
    });
    const link = await screen.findByRole('link', { name: 'Retro PAL' });
    expect(link.getAttribute('href')).toBe('/c/01940000-0000-7000-8000-00000000c001');
    expect(screen.getByText('12 ítems')).toBeTruthy();
    expect(screen.getByText('Colecciones públicas')).toBeTruthy();
  });

  it('sin colecciones públicas, lo dice', async () => {
    const http = await setup('bob');
    http.expectOne(`${API}/profiles/bob`).flush({
      handle: 'bob',
      displayName: null,
      bio: null,
      country: null,
      memberSince: '2026-03-01T10:00:00.000Z',
      followers: 3,
      following: 1,
    });
    (await vi.waitFor(() => http.expectOne(`${API}/profiles/bob/collections`))).flush({
      items: [],
      totals: { collections: 0, items: 0 },
    });
    expect(await screen.findByText('Todavía no ha compartido ninguna colección.')).toBeTruthy();
  });

  it('si fallan las colecciones, el perfil se sigue viendo', async () => {
    const http = await setup('bob');
    http.expectOne(`${API}/profiles/bob`).flush({
      handle: 'bob',
      displayName: null,
      bio: null,
      country: null,
      memberSince: '2026-03-01T10:00:00.000Z',
      followers: 3,
      following: 1,
    });
    (await vi.waitFor(() => http.expectOne(`${API}/profiles/bob/collections`))).flush(
      problem(500, 'internal_error'),
      { status: 500, statusText: 'Error' },
    );
    expect(await screen.findByRole('heading', { level: 1, name: '@bob' })).toBeTruthy();
    expect(screen.queryByText('Colecciones públicas')).toBeNull();
  });

  it('sin nombre visible, el título es el alias; si no existe, lo dice sin reintentar', async () => {
    const http = await setup('nadie');
    http
      .expectOne(`${API}/profiles/nadie`)
      .flush(problem(404, 'profile_not_found'), { status: 404, statusText: 'Not Found' });
    expect(await screen.findByText('No hay ningún coleccionista con ese alias.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Reintentar/ })).toBeNull();
  });

  it('el alias hace de título si no hay nombre', async () => {
    const http = await setup('bob');
    http.expectOne(`${API}/profiles/bob`).flush({
      handle: 'bob',
      displayName: null,
      bio: null,
      country: null,
      memberSince: '2026-03-01T10:00:00.000Z',
      followers: 3,
      following: 1,
    });
    expect(await screen.findByRole('heading', { level: 1, name: '@bob' })).toBeTruthy();
  });

  describe('seguir', () => {
    const ada = {
      handle: 'ada_retro',
      displayName: 'Ada',
      bio: null,
      country: null,
      memberSince: '2026-03-01T10:00:00.000Z',
      followers: 3,
      following: 1,
    };
    const flushProfile = async (http: ReturnType<typeof backend>) => {
      http.expectOne(`${API}/profiles/ada_retro`).flush(ada);
      (await vi.waitFor(() => http.expectOne(`${API}/profiles/ada_retro/collections`))).flush({
        items: [],
        totals: { collections: 0, items: 0 },
      });
    };
    const mine = (handle: string) => ({ ...ada, handle, updatedAt: ada.memberSince });

    it('sin cuenta, invita a entrar para seguir y vuelve al perfil', async () => {
      const http = await setup('ada_retro');
      TestBed.inject(SessionStore).clear();
      await flushProfile(http);
      const link = await screen.findByRole('link', { name: 'Entra para seguir' });
      expect(link.getAttribute('href')).toBe('/auth/login?returnUrl=%2Fu%2Fada_retro');
    });

    it('con cuenta, sigue y deja de seguir y actualiza el contador', async () => {
      const user = userEvent.setup();
      const http = await setup('ada_retro');
      TestBed.inject(SessionStore).start(aSession());
      await flushProfile(http);
      (await vi.waitFor(() => http.expectOne(`${API}/me/profile`))).flush(mine('bob'));
      (await vi.waitFor(() => http.expectOne(`${API}/profiles/ada_retro/follow`))).flush({
        following: false,
      });
      (await vi.waitFor(() => http.expectOne(`${API}/profiles/ada_retro/block`))).flush({
        blocked: false,
      });

      await user.click(await screen.findByRole('button', { name: 'Seguir' }));
      const put = http.expectOne(`${API}/profiles/ada_retro/follow`);
      expect(put.request.method).toBe('PUT');
      put.flush(null, { status: 204, statusText: 'No Content' });
      const unfollow = await screen.findByRole('button', { name: 'Dejar de seguir' });
      expect(screen.getByRole('link', { name: '4' }).getAttribute('href')).toBe(
        '/u/ada_retro/followers',
      );

      await user.click(unfollow);
      const del = http.expectOne(`${API}/profiles/ada_retro/follow`);
      expect(del.request.method).toBe('DELETE');
      del.flush(null, { status: 204, statusText: 'No Content' });
      expect(await screen.findByRole('button', { name: 'Seguir' })).toBeTruthy();
      expect(screen.getByRole('link', { name: '3' })).toBeTruthy();
    });

    it('permite bloquear y desbloquear y ofrece denunciar a la persona', async () => {
      const user = userEvent.setup();
      const http = await setup('ada_retro');
      TestBed.inject(SessionStore).start(aSession());
      await flushProfile(http);
      (await vi.waitFor(() => http.expectOne(`${API}/me/profile`))).flush(mine('bob'));
      (await vi.waitFor(() => http.expectOne(`${API}/profiles/ada_retro/follow`))).flush({
        following: false,
      });
      (await vi.waitFor(() => http.expectOne(`${API}/profiles/ada_retro/block`))).flush({
        blocked: false,
      });
      expect(await screen.findByRole('button', { name: 'Denunciar' })).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Enviar mensaje' }).getAttribute('href')).toBe(
        '/messages?to=ada_retro',
      );

      await user.click(await screen.findByRole('button', { name: 'Bloquear' }));
      const put = http.expectOne(`${API}/profiles/ada_retro/block`);
      expect(put.request.method).toBe('PUT');
      put.flush(null, { status: 204, statusText: 'No Content' });
      await user.click(await screen.findByRole('button', { name: 'Desbloquear' }));
      const del = http.expectOne(`${API}/profiles/ada_retro/block`);
      expect(del.request.method).toBe('DELETE');
      del.flush(null, { status: 204, statusText: 'No Content' });
      expect(await screen.findByRole('button', { name: 'Bloquear' })).toBeTruthy();
    });

    it('en el perfil propio ofrece editarlo en lugar de seguir', async () => {
      const http = await setup('ada_retro');
      TestBed.inject(SessionStore).start(aSession());
      await flushProfile(http);
      (await vi.waitFor(() => http.expectOne(`${API}/me/profile`))).flush(mine('ada_retro'));
      const edit = await screen.findByRole('link', { name: 'Editar tu perfil' });
      expect(edit.getAttribute('href')).toBe('/account/profile');
      expect(screen.queryByRole('button', { name: 'Seguir' })).toBeNull();
    });

    it('sin perfil propio, explica que hace falta y enlaza para crearlo', async () => {
      const user = userEvent.setup();
      const http = await setup('ada_retro');
      TestBed.inject(SessionStore).start(aSession());
      await flushProfile(http);
      (await vi.waitFor(() => http.expectOne(`${API}/me/profile`))).flush(
        problem(404, 'profile_not_found'),
        { status: 404, statusText: 'Not Found' },
      );
      (await vi.waitFor(() => http.expectOne(`${API}/profiles/ada_retro/follow`))).flush({
        following: false,
      });
      (await vi.waitFor(() => http.expectOne(`${API}/profiles/ada_retro/block`))).flush({
        blocked: false,
      });
      await user.click(await screen.findByRole('button', { name: 'Seguir' }));
      http
        .expectOne(`${API}/profiles/ada_retro/follow`)
        .flush(problem(409, 'profile_required'), { status: 409, statusText: 'Conflict' });
      expect(await screen.findByText(/necesitas tu propio perfil público/)).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Crear mi perfil' })).toBeTruthy();
    });

    it('si no se puede saber si le sigue, no ofrece el botón', async () => {
      const http = await setup('ada_retro');
      TestBed.inject(SessionStore).start(aSession());
      await flushProfile(http);
      (await vi.waitFor(() => http.expectOne(`${API}/me/profile`))).flush(mine('bob'));
      (await vi.waitFor(() => http.expectOne(`${API}/profiles/ada_retro/follow`))).flush(
        problem(500, 'internal_error'),
        { status: 500, statusText: 'Error' },
      );
      await vi.waitFor(() => {
        expect(screen.queryByRole('button', { name: 'Seguir' })).toBeNull();
      });
    });
  });
});
