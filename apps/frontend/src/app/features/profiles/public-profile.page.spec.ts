import { render, screen } from '@testing-library/angular';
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
  it('enseña nombre, alias, biografía, país y antigüedad', async () => {
    const http = await setup('ada_retro');
    http.expectOne(`${API}/profiles/ada_retro`).flush({
      handle: 'ada_retro',
      displayName: 'Ada',
      bio: 'Coleccionista de PS2',
      country: 'ES',
      memberSince: '2026-03-01T10:00:00.000Z',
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
    });
    expect(await screen.findByRole('heading', { level: 1, name: '@bob' })).toBeTruthy();
  });
});
