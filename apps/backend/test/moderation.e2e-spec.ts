import {
  auditPageSchema,
  blockStatusSchema,
  collectionSchema,
  commentPageSchema,
  commentSchema,
  followStatusSchema,
  itemSchema,
  profileSummaryPageSchema,
  reportCreatedSchema,
  reportPageSchema,
  reportSchema,
} from '@gestocolecciones/contracts';
import { PS2 } from '../src/modules/catalog/testing/platform.fixtures.js';
import { Profile } from '../src/modules/profiles/domain/profile.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Auth = { authorization: string };

describe('Denuncias, bloqueos y moderación (e2e)', () => {
  let t: TestApp;
  let ada: Auth;
  let bob: Auth;
  let mod: Auth;
  let admin: Auth;
  let collectionId: string;
  let itemId: string;
  let commentId: string;

  const ids = {
    ada: '00000000-0000-7000-8000-000000000001',
    bob: '00000000-0000-7000-8000-000000000002',
    mod: '00000000-0000-7000-8000-000000000003',
    admin: '00000000-0000-7000-8000-000000000004',
  };

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, { id: ids.ada, email: 'ada@example.com' });
    bob = await signInAs(t, { id: ids.bob, email: 'bob@example.com' });
    mod = await signInAs(t, { id: ids.mod, email: 'mod@example.com', role: 'moderator' });
    admin = await signInAs(t, { id: ids.admin, email: 'admin@example.com', role: 'admin' });
    for (const [headers, handle, id] of [
      [ada, 'ada_retro', ids.ada],
      [bob, 'bob', ids.bob],
      [mod, 'mod_team', ids.mod],
      [admin, 'root_team', ids.admin],
    ] as const) {
      await t.app.inject({
        method: 'PUT',
        url: '/api/v1/me/profile',
        headers,
        payload: { handle, displayName: null, bio: null, country: null },
      });
      // Los perfiles de las pruebas son recientes: se envejecen para no chocar con los límites de cuentas nuevas.
      const [found] = await t.profiles.findByUserIds([id]);
      if (!found) throw new Error('falta el perfil');
      await t.profiles.save(
        Profile.restore({ ...found.toProps(), createdAt: new Date('2026-01-01T00:00:00.000Z') }),
      );
    }
    const created = await t.app.inject({
      method: 'POST',
      url: '/api/v1/collections',
      headers: ada,
      payload: { typeId: 'videogames', name: 'Retro PAL' },
    });
    collectionId = collectionSchema.parse(created.json()).id;
    await t.app.inject({
      method: 'PATCH',
      url: `/api/v1/collections/${collectionId}`,
      headers: ada,
      payload: { visibility: 'public' },
    });
    const item = await t.app.inject({
      method: 'POST',
      url: `/api/v1/collections/${collectionId}/items`,
      headers: ada,
      payload: { kind: 'game', title: 'Ico', attributes: { platform: PS2.id, format: 'physical' } },
    });
    itemId = itemSchema.parse(item.json()).id;
    const comment = await t.app.inject({
      method: 'POST',
      url: `/api/v1/social/items/${itemId}/comments`,
      headers: bob,
      payload: { body: 'Un comentario muy feo' },
    });
    commentId = commentSchema.parse(comment.json()).id;
  });

  afterEach(async () => {
    await t.close();
  });

  const report = (headers: Auth, kind: string, target: string, reason = 'spam') =>
    t.app.inject({
      method: 'POST',
      url: '/api/v1/reports',
      headers,
      payload: { kind, target, reason, details: 'motivo' },
    });
  const get = (headers: Auth, url: string) => t.app.inject({ method: 'GET', url, headers });

  it('exige sesión y una persona normal no entra en la cola', async () => {
    expect((await t.app.inject({ method: 'POST', url: '/api/v1/reports' })).statusCode).toBe(401);
    expect(
      (await t.app.inject({ method: 'GET', url: '/api/v1/moderation/reports' })).statusCode,
    ).toBe(401);
    for (const url of ['/api/v1/moderation/reports', '/api/v1/moderation/audit']) {
      expect((await get(ada, url)).statusCode).toBe(403);
    }
    // Moderar no da acceso al diario: es solo para administración.
    expect((await get(mod, '/api/v1/moderation/audit')).statusCode).toBe(403);
  });

  it('quitar el rol de moderación corta el acceso al momento, aunque el token diga otra cosa', async () => {
    expect((await get(mod, '/api/v1/moderation/reports')).statusCode).toBe(200);
    const stored = await t.users.findById(ids.mod);
    stored?.changeRole('user', t.clock.now());
    if (stored) await t.users.save(stored);

    // El token aún dice moderator, pero manda lo guardado.
    expect((await get(mod, '/api/v1/moderation/reports')).statusCode).toBe(403);
  });

  it('denuncia comentarios, contenido y personas y rechaza lo que no procede', async () => {
    expect((await report(ada, 'comment', commentId)).statusCode).toBe(201);
    expect((await report(ada, 'collection', collectionId)).statusCode).toBe(403); // es suya
    expect((await report(bob, 'collection', collectionId)).statusCode).toBe(201);
    expect((await report(bob, 'item', itemId)).statusCode).toBe(201);
    expect((await report(bob, 'user', 'ada_retro')).statusCode).toBe(201);
    expect((await report(ada, 'comment', commentId)).statusCode).toBe(409);
    expect((await report(ada, 'user', 'nadie')).statusCode).toBe(404);
    expect((await report(ada, 'comment', 'no-es-un-id')).statusCode).toBe(404);
    expect((await report(ada, 'tema', 'x')).statusCode).toBe(400);
    expect(
      (
        await t.app.inject({
          method: 'POST',
          url: '/api/v1/reports',
          headers: ada,
          payload: { kind: 'user', target: 'bob', reason: 'spam', details: 'x'.repeat(1001) },
        })
      ).statusCode,
    ).toBe(400);
  });

  it('la cola la ve quien modera, con lo denunciado, y queda en el diario que ve administración', async () => {
    const created = reportCreatedSchema.parse(
      (await report(ada, 'comment', commentId, 'harassment')).json(),
    );

    const queue = reportPageSchema.parse((await get(mod, '/api/v1/moderation/reports')).json());
    expect(queue.items).toHaveLength(1);
    expect(queue.items[0]).toMatchObject({
      id: created.id,
      kind: 'comment',
      reason: 'harassment',
      status: 'open',
      label: 'Un comentario muy feo',
      reporter: { handle: 'ada_retro' },
      owner: { handle: 'bob' },
      context: { collectionId, itemId },
      resolution: null,
    });
    expect((await get(mod, `/api/v1/moderation/reports/${created.id}`)).statusCode).toBe(200);
    expect((await get(mod, '/api/v1/moderation/reports/no-es-uuid')).statusCode).toBe(404);
    expect((await get(mod, '/api/v1/moderation/reports?status=raro')).statusCode).toBe(400);

    t.clock.advance(1000);
    const audit = auditPageSchema.parse((await get(admin, '/api/v1/moderation/audit')).json());
    expect(audit.items.map((e) => [e.action, e.actor?.handle])).toEqual([
      ['view_audit', 'root_team'],
      ['view_report', 'mod_team'],
      ['list_reports', 'mod_team'],
    ]);
  });

  it('cerrar una denuncia con infracción retira el comentario; descartarla no hace nada', async () => {
    const bad = reportCreatedSchema.parse((await report(ada, 'comment', commentId)).json());
    const resolve = (id: string, payload: object, headers = mod) =>
      t.app.inject({
        method: 'POST',
        url: `/api/v1/moderation/reports/${id}/resolve`,
        headers,
        payload,
      });

    expect((await resolve(bad.id, { resolution: 'actioned' }, ada)).statusCode).toBe(403);
    const closed = await resolve(bad.id, { resolution: 'actioned', note: 'Insulta' });
    expect(closed.statusCode).toBe(200);
    expect(reportSchema.parse(closed.json())).toMatchObject({
      status: 'actioned',
      resolution: { by: { handle: 'mod_team' }, note: 'Insulta' },
    });
    const comments = commentPageSchema.parse(
      (
        await t.app.inject({ method: 'GET', url: `/api/v1/social/items/${itemId}/comments` })
      ).json(),
    );
    expect(comments.items).toEqual([]);
    expect((await resolve(bad.id, { resolution: 'dismissed' })).statusCode).toBe(409);
    expect((await resolve(bad.id, { resolution: 'raro' })).statusCode).toBe(400);

    const other = reportCreatedSchema.parse((await report(bob, 'user', 'ada_retro')).json());
    expect((await resolve(other.id, { resolution: 'dismissed' })).statusCode).toBe(200);
    const closedList = reportPageSchema.parse(
      (await get(mod, '/api/v1/moderation/reports?status=dismissed')).json(),
    );
    expect(closedList.items.map((r) => r.id)).toEqual([other.id]);
    expect(
      reportPageSchema.parse((await get(mod, '/api/v1/moderation/reports')).json()).items,
    ).toEqual([]);
  });

  it('bloquear impide los mensajes en los dos sentidos, se lista y se deshace', async () => {
    const block = (headers: Auth, method: 'PUT' | 'DELETE', handle: string) =>
      t.app.inject({ method, url: `/api/v1/profiles/${handle}/block`, headers });
    const write = (headers: Auth, handle: string) =>
      t.app.inject({
        method: 'POST',
        url: '/api/v1/me/conversations',
        headers,
        payload: { handle, body: 'hola' },
      });

    expect((await block(ada, 'PUT', 'ada_retro')).statusCode).toBe(400);
    expect((await block(ada, 'PUT', 'nadie')).statusCode).toBe(404);
    expect((await block(ada, 'PUT', 'bob')).statusCode).toBe(204);
    expect((await block(ada, 'PUT', 'bob')).statusCode).toBe(204);
    expect(blockStatusSchema.parse((await get(ada, '/api/v1/profiles/bob/block')).json())).toEqual({
      blocked: true,
    });
    expect(
      blockStatusSchema.parse((await get(bob, '/api/v1/profiles/ada_retro/block')).json()),
    ).toEqual({
      blocked: false,
    });
    expect(
      profileSummaryPageSchema.parse((await get(ada, '/api/v1/me/blocks')).json()).items,
    ).toEqual([{ handle: 'bob', displayName: null }]);

    expect((await write(bob, 'ada_retro')).statusCode).toBe(403);
    expect((await write(ada, 'bob')).statusCode).toBe(403);

    expect((await block(ada, 'DELETE', 'bob')).statusCode).toBe(204);
    expect((await write(bob, 'ada_retro')).statusCode).toBe(201);
  });

  it('bloquear corta los seguimientos e impide seguir, comentar, dar me gusta y valorar', async () => {
    const call = (headers: Auth, method: 'PUT' | 'POST', url: string, payload?: object) =>
      t.app.inject({ method, url: `/api/v1${url}`, headers, ...(payload ? { payload } : {}) });
    expect((await call(bob, 'PUT', '/profiles/ada_retro/follow')).statusCode).toBe(204);

    expect((await call(ada, 'PUT', '/profiles/bob/block')).statusCode).toBe(204);

    expect(
      followStatusSchema.parse((await get(bob, '/api/v1/profiles/ada_retro/follow')).json()),
    ).toEqual({ following: false });
    const denied = [
      await call(bob, 'PUT', '/profiles/ada_retro/follow'),
      await call(ada, 'PUT', '/profiles/bob/follow'),
      await call(bob, 'POST', `/social/items/${itemId}/comments`, { body: 'otra vez' }),
      await call(bob, 'PUT', `/social/items/${itemId}/like`),
      await call(bob, 'PUT', `/social/items/${itemId}/rating`, { dimension: 'rarity', value: 1 }),
    ];
    for (const res of denied) {
      expect(res.statusCode).toBe(403);
      expect(res.json()).toMatchObject({ code: 'interaction_not_allowed' });
    }
  });
});
