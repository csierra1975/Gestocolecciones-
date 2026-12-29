import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { FollowListPage } from './follow-list.page';
import {
  httpTestingProviders,
  problemBody as problem,
  TEST_API as API,
  testBackend as backend,
} from './profiles.testing';

async function setup(direction: 'followers' | 'following') {
  await render(FollowListPage, {
    imports: [provideTestingI18n()],
    providers: httpTestingProviders(),
    inputs: { handle: 'ada_retro', direction },
  });
  return backend();
}

describe('FollowListPage', () => {
  it('lista los seguidores con enlace a su perfil y carga más', async () => {
    const http = await setup('followers');
    const first = http.expectOne((r) => r.url === `${API}/profiles/ada_retro/followers`);
    expect(first.request.params.get('limit')).toBe('30');
    first.flush({
      items: [
        { handle: 'bob', displayName: 'Bob' },
        { handle: 'carol', displayName: null },
      ],
      nextCursor: 'next',
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Seguidores' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Bob/ }).getAttribute('href')).toBe('/u/bob');
    expect(screen.getByRole('link', { name: '@carol' })).toBeTruthy();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Cargar más' }));
    http
      .expectOne(
        (r) => r.url === `${API}/profiles/ada_retro/followers` && r.params.get('cursor') === 'next',
      )
      .flush({ items: [{ handle: 'dan', displayName: null }], nextCursor: null });
    expect(await screen.findByRole('link', { name: '@dan' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cargar más' })).toBeNull();
  });

  it('sin seguidos, lo dice; si falla cargar más, avisa', async () => {
    const http = await setup('following');
    http
      .expectOne((r) => r.url === `${API}/profiles/ada_retro/following`)
      .flush({ items: [], nextCursor: 'next' });
    expect(await screen.findByText('Todavía no sigue a nadie.')).toBeTruthy();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Cargar más' }));
    http
      .expectOne((r) => r.params.get('cursor') === 'next')
      .flush(problem(500, 'internal_error'), { status: 500, statusText: 'Error' });
    expect(
      await screen.findByText(
        'No podemos continuar ahora mismo. Revisa tu conexión e inténtalo de nuevo.',
      ),
    ).toBeTruthy();
  });

  it('si el perfil no existe, lo dice sin reintentar', async () => {
    const http = await setup('followers');
    http
      .expectOne((r) => r.url === `${API}/profiles/ada_retro/followers`)
      .flush(problem(404, 'profile_not_found'), { status: 404, statusText: 'Not Found' });
    expect(await screen.findByText('No hay ningún coleccionista con ese alias.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Reintentar/ })).toBeNull();
  });
});
