import {
  problemDetailsSchema,
  profileSchema,
  publicProfileSchema,
} from '@gestocolecciones/contracts';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

describe('Perfiles públicos (e2e)', () => {
  let t: TestApp;
  let ada: { authorization: string };
  let bob: { authorization: string };

  beforeAll(async () => {
    t = await createTestApp();
    ada = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000001',
      email: 'ada@example.com',
    });
    bob = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000002',
      email: 'bob@example.com',
    });
  });

  afterAll(async () => {
    await t.close();
  });

  const save = (headers: Record<string, string>, payload: object) =>
    t.app.inject({ method: 'PUT', url: '/api/v1/me/profile', headers, payload });

  it('crea el perfil propio y lo enseña en público sin el email', async () => {
    const missing = await t.app.inject({ method: 'GET', url: '/api/v1/me/profile', headers: ada });
    expect(missing.statusCode).toBe(404);
    expect(problemDetailsSchema.parse(missing.json()).code).toBe('profile_not_found');

    const saved = await save(ada, {
      handle: 'Ada_Retro',
      displayName: 'Ada',
      bio: 'Coleccionista de PS2',
      country: 'es',
    });
    expect(saved.statusCode).toBe(200);
    expect(profileSchema.parse(saved.json())).toMatchObject({ handle: 'ada_retro', country: 'ES' });

    // Sin token: la vista pública.
    const res = await t.app.inject({ method: 'GET', url: '/api/v1/profiles/ADA_RETRO' });
    expect(res.statusCode).toBe(200);
    expect(Object.keys(res.json<object>()).sort()).toEqual(
      ['bio', 'country', 'displayName', 'followers', 'following', 'handle', 'memberSince'].sort(),
    );
    expect(publicProfileSchema.parse(res.json()).handle).toBe('ada_retro');
    expect(res.body).not.toContain('ada@example.com');
    expect(res.body).not.toContain('00000000-0000-7000-8000-000000000001');
  });

  it('el alias de otra persona da 409 y uno inválido 400', async () => {
    await save(ada, { handle: 'ada_retro', displayName: null, bio: null, country: null });
    const taken = await save(bob, {
      handle: 'ADA_RETRO',
      displayName: null,
      bio: null,
      country: null,
    });
    expect(taken.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(taken.json()).code).toBe('handle_taken');

    const reserved = await save(bob, {
      handle: 'admin',
      displayName: null,
      bio: null,
      country: null,
    });
    expect(reserved.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(reserved.json()).errors).toEqual([
      expect.objectContaining({ path: 'handle', code: 'handle_reserved' }),
    ]);
    const bad = await save(bob, { handle: 'b ob', email: 'x@y.z' });
    expect(bad.statusCode).toBe(400);
  });

  it('un perfil que no existe da 404, también con alias imposibles', async () => {
    for (const handle of ['nadie', 'x'.repeat(60)]) {
      const res = await t.app.inject({ method: 'GET', url: `/api/v1/profiles/${handle}` });
      expect(res.statusCode).toBe(404);
      expect(problemDetailsSchema.parse(res.json()).code).toBe('profile_not_found');
    }
  });

  it('editar el perfil propio exige sesión', async () => {
    const res = await t.app.inject({
      method: 'PUT',
      url: '/api/v1/me/profile',
      payload: { handle: 'intruso', displayName: null, bio: null, country: null },
    });
    expect(res.statusCode).toBe(401);
  });
});
