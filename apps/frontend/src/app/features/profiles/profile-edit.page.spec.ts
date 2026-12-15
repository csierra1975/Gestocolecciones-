import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import type { Profile } from '../../data-access/profiles/profiles-api.service';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import {
  httpTestingProviders,
  problemBody as problem,
  TEST_API as API,
  testBackend as backend,
} from './profiles.testing';
import { ProfileEditPage } from './profile-edit.page';

const URL = `${API}/me/profile`;

const aProfile = (overrides: Partial<Profile> = {}): Profile => ({
  handle: 'ada_retro',
  displayName: 'Ada',
  bio: 'Coleccionista de PS2',
  country: 'ES',
  memberSince: '2026-03-01T10:00:00.000Z',
  followers: 0,
  following: 0,
  updatedAt: '2026-03-01T10:00:00.000Z',
  ...overrides,
});

async function setup() {
  await render(ProfileEditPage, {
    imports: [provideTestingI18n()],
    providers: httpTestingProviders(),
  });
  return backend();
}

describe('ProfileEditPage', () => {
  it('sin perfil ofrece crearlo, escribe el alias en minúsculas y lo guarda', async () => {
    const user = userEvent.setup();
    const http = await setup();
    http
      .expectOne(URL)
      .flush(problem(404, 'profile_not_found'), { status: 404, statusText: 'Not Found' });

    expect(await screen.findByRole('heading', { name: 'Crea tu perfil público' })).toBeTruthy();
    await user.type(screen.getByLabelText('Alias'), '@Ada_Retro');
    expect(screen.getByLabelText<HTMLInputElement>('Alias').value).toBe('ada_retro');
    await user.type(screen.getByLabelText('Nombre visible'), 'Ada');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    const save = http.expectOne((req) => req.url === URL && req.method === 'PUT');
    expect(save.request.body).toEqual({
      handle: 'ada_retro',
      displayName: 'Ada',
      bio: null,
      country: null,
    });
    save.flush(aProfile({ bio: null, country: null }));
    expect(await screen.findByText('Perfil guardado.')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Ver cómo lo ven los demás' }).getAttribute('href'),
    ).toBe('/u/ada_retro');
  });

  it('carga el perfil existente y explica los errores del alias', async () => {
    const user = userEvent.setup();
    const http = await setup();
    http.expectOne(URL).flush(aProfile());

    expect(await screen.findByRole('heading', { name: 'Tu perfil público' })).toBeTruthy();
    const handle = screen.getByLabelText<HTMLInputElement>('Alias');
    expect(handle.value).toBe('ada_retro');
    expect(screen.getByText('20 de 500 caracteres')).toBeTruthy();

    await user.clear(handle);
    await user.type(handle, '1a');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(screen.getByText('El alias es demasiado corto (mínimo 3 caracteres).')).toBeTruthy();
    http.expectNone(URL);

    await user.clear(handle);
    await user.type(handle, 'ocupado');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    http
      .expectOne((req) => req.method === 'PUT')
      .flush(problem(409, 'handle_taken'), { status: 409, statusText: 'Conflict' });
    expect(await screen.findAllByText('Ese alias ya lo usa otra persona.')).toHaveLength(2);

    await user.clear(handle);
    await user.type(handle, 'admin');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    http
      .expectOne((req) => req.method === 'PUT')
      .flush(problem(400, 'validation_failed', [{ path: 'handle', code: 'handle_reserved' }]), {
        status: 400,
        statusText: 'Bad Request',
      });
    expect(await screen.findByText('Ese alias está reservado. Elige otro.')).toBeTruthy();
  });
});
