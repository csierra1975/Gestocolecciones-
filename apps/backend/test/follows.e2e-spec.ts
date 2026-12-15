import {
  followStatusSchema,
  problemDetailsSchema,
  profileSummaryPageSchema,
  publicProfileSchema,
} from '@gestocolecciones/contracts';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

describe('Seguir a coleccionistas (e2e)', () => {
  let t: TestApp;
  let ada: { authorization: string };
  let bob: { authorization: string };
  let carol: { authorization: string };
  let dan: { authorization: string };

  const id = (n: number) => `00000000-0000-7000-8000-00000000000${String(n)}`;

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, { id: id(1), email: 'ada@example.com' });
    bob = await signInAs(t, { id: id(2), email: 'bob@example.com' });
    carol = await signInAs(t, { id: id(3), email: 'carol@example.com' });
    // Dan no tiene perfil.
    dan = await signInAs(t, { id: id(4), email: 'dan@example.com' });
    for (const [headers, handle] of [
      [ada, 'ada_retro'],
      [bob, 'bob'],
      [carol, 'carol'],
    ] as const) {
      await t.app.inject({
        method: 'PUT',
        url: '/api/v1/me/profile',
        headers,
        payload: { handle, displayName: null, bio: null, country: null },
      });
    }
  });

  afterEach(async () => {
    await t.close();
  });

  const follow = (
    headers: Record<string, string>,
    handle: string,
    method: 'PUT' | 'DELETE' = 'PUT',
  ) => t.app.inject({ method, url: `/api/v1/profiles/${handle}/follow`, headers });

  it('sigue, consulta el estado, cuenta y deja de seguir', async () => {
    expect((await follow(bob, 'ADA_RETRO')).statusCode).toBe(204);
    expect((await follow(bob, 'ada_retro')).statusCode).toBe(204);
    t.clock.advance(1000);
    expect((await follow(carol, 'ada_retro')).statusCode).toBe(204);

    const status = await t.app.inject({
      method: 'GET',
      url: '/api/v1/profiles/ada_retro/follow',
      headers: bob,
    });
    expect(followStatusSchema.parse(status.json())).toEqual({ following: true });

    const profile = await t.app.inject({ method: 'GET', url: '/api/v1/profiles/ada_retro' });
    expect(publicProfileSchema.parse(profile.json())).toMatchObject({
      followers: 2,
      following: 0,
    });

    const followers = await t.app.inject({
      method: 'GET',
      url: '/api/v1/profiles/ada_retro/followers?limit=1',
    });
    const first = profileSummaryPageSchema.parse(followers.json());
    expect(first.items).toEqual([{ handle: 'carol', displayName: null }]);
    expect(followers.body).not.toContain('carol@example.com');
    const next = await t.app.inject({
      method: 'GET',
      url: `/api/v1/profiles/ada_retro/followers?limit=1&cursor=${first.nextCursor ?? ''}`,
    });
    expect(profileSummaryPageSchema.parse(next.json())).toEqual({
      items: [{ handle: 'bob', displayName: null }],
      nextCursor: null,
    });

    const following = await t.app.inject({ method: 'GET', url: '/api/v1/profiles/bob/following' });
    expect(profileSummaryPageSchema.parse(following.json()).items).toEqual([
      { handle: 'ada_retro', displayName: null },
    ]);

    expect((await follow(bob, 'ada_retro', 'DELETE')).statusCode).toBe(204);
    expect((await follow(bob, 'ada_retro', 'DELETE')).statusCode).toBe(204);
    const after = await t.app.inject({
      method: 'GET',
      url: '/api/v1/profiles/ada_retro/follow',
      headers: bob,
    });
    expect(followStatusSchema.parse(after.json())).toEqual({ following: false });
  });

  it('no deja seguirse a sí mismo, ni seguir sin perfil, ni a quien no existe', async () => {
    const self = await follow(ada, 'ada_retro');
    expect(self.statusCode).toBe(400);
    expect(problemDetailsSchema.parse(self.json()).errors).toEqual([
      expect.objectContaining({ path: 'handle', code: 'cannot_follow_self' }),
    ]);
    const noProfile = await follow(dan, 'ada_retro');
    expect(noProfile.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(noProfile.json()).code).toBe('profile_required');
    expect((await follow(bob, 'nadie')).statusCode).toBe(404);
    expect((await follow(bob, 'nadie', 'DELETE')).statusCode).toBe(404);
    expect((await follow(bob, 'a'.repeat(40))).statusCode).toBe(404);
    const noAccount = await t.app.inject({
      method: 'PUT',
      url: '/api/v1/profiles/ada_retro/follow',
    });
    expect(noAccount.statusCode).toBe(401);
  });

  it('las listas validan el cursor y dan 404 para un perfil que no existe', async () => {
    const badCursor = await t.app.inject({
      method: 'GET',
      url: '/api/v1/profiles/ada_retro/followers?cursor=nope',
    });
    expect(badCursor.statusCode).toBe(400);
    const missing = await t.app.inject({ method: 'GET', url: '/api/v1/profiles/nadie/following' });
    expect(missing.statusCode).toBe(404);
  });
});
