import { collectionSchema, itemSchema, notificationPageSchema } from '@gestocolecciones/contracts';
import { PS2 } from '../src/modules/catalog/testing/platform.fixtures.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Auth = { authorization: string };

describe('Notificaciones (e2e)', () => {
  let t: TestApp;
  let ada: Auth;
  let bob: Auth;
  let collectionId: string;
  let itemId: string;

  const ids = {
    ada: '00000000-0000-7000-8000-000000000001',
    bob: '00000000-0000-7000-8000-000000000002',
  };

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, { id: ids.ada, email: 'ada@example.com' });
    bob = await signInAs(t, { id: ids.bob, email: 'bob@example.com' });
    for (const [headers, handle] of [
      [ada, 'ada_retro'],
      [bob, 'bob'],
    ] as const) {
      await t.app.inject({
        method: 'PUT',
        url: '/api/v1/me/profile',
        headers,
        payload: { handle, displayName: null, bio: null, country: null },
      });
    }
    t.clock.advance(8 * 24 * 3600 * 1000);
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
    // Los logros de catalogar avisan: se empieza sin esos avisos.
    await t.settleNotifications();
  });

  afterEach(async () => {
    await t.close();
  });

  const list = async (headers: Auth, query = '') => {
    const res = await t.app.inject({
      method: 'GET',
      url: `/api/v1/me/notifications${query}`,
      headers,
    });
    return { res, page: res.statusCode === 200 ? notificationPageSchema.parse(res.json()) : null };
  };
  const follow = () =>
    t.app.inject({ method: 'PUT', url: '/api/v1/profiles/ada_retro/follow', headers: bob });
  const comment = (headers: Auth) =>
    t.app.inject({
      method: 'POST',
      url: `/api/v1/social/items/${itemId}/comments`,
      headers,
      payload: { body: 'Qué joya' },
    });

  it('exige sesión', async () => {
    for (const [method, url] of [
      ['GET', '/api/v1/me/notifications'],
      ['GET', '/api/v1/me/notifications/stream'],
      ['POST', '/api/v1/me/notifications/read'],
      ['PUT', `/api/v1/me/notifications/${ids.ada}/read`],
    ] as const) {
      expect((await t.app.inject({ method, url })).statusCode).toBe(401);
    }
  });

  it('avisa de un seguimiento nuevo solo una vez', async () => {
    await follow();
    await follow();
    await t.drainOutbox();
    const { page } = await list(ada);
    expect(page?.unread).toBe(1);
    expect(page?.items).toHaveLength(1);
    expect(page?.items[0]).toMatchObject({
      type: 'new_follower',
      read: false,
      collectionId: null,
      itemId: null,
      actor: { handle: 'bob' },
    });
    expect((await list(bob)).page?.items).toEqual([]);
  });

  it('avisa del comentario al dueño con enlace al contenido y no se avisa a sí mismo', async () => {
    await comment(bob);
    await comment(ada);
    await t.drainOutbox();
    const { page } = await list(ada);
    expect(page?.items).toHaveLength(1);
    expect(page?.items[0]).toMatchObject({ type: 'new_comment', collectionId, itemId });
  });

  it('marca como leído uno o todos y rechaza ajenos o inexistentes', async () => {
    await follow();
    await comment(bob);
    await t.drainOutbox();
    const first = (await list(ada)).page?.items ?? [];
    expect(first).toHaveLength(2);
    const id = first[0]?.id ?? '';

    expect(
      (
        await t.app.inject({
          method: 'PUT',
          url: `/api/v1/me/notifications/${id}/read`,
          headers: bob,
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await t.app.inject({
          method: 'PUT',
          url: `/api/v1/me/notifications/${ids.bob}/read`,
          headers: ada,
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await t.app.inject({
          method: 'PUT',
          url: `/api/v1/me/notifications/${id}/read`,
          headers: ada,
        })
      ).statusCode,
    ).toBe(204);
    expect((await list(ada)).page?.unread).toBe(1);

    expect(
      (await t.app.inject({ method: 'POST', url: '/api/v1/me/notifications/read', headers: ada }))
        .statusCode,
    ).toBe(204);
    expect((await list(ada)).page?.unread).toBe(0);
  });

  it('pagina con cursor y rechaza uno inválido', async () => {
    await follow();
    await comment(bob);
    await t.drainOutbox();
    const one = (await list(ada, '?limit=1')).page;
    expect(one?.items).toHaveLength(1);
    expect(one?.nextCursor).toBeTruthy();
    expect(one?.unread).toBe(2);
    const two = (await list(ada, `?limit=1&cursor=${one?.nextCursor ?? ''}`)).page;
    expect(two?.items).toHaveLength(1);
    expect(two?.items[0]?.id).not.toBe(one?.items[0]?.id);
    expect((await list(ada, '?cursor=basura')).res.statusCode).toBe(400);
  });

  it('entrega los avisos por SSE a la persona conectada', async () => {
    await t.app.listen({ port: 0, host: '127.0.0.1' });
    const address = t.app.getHttpServer().address() as { port: number };
    const controller = new AbortController();
    const res = await fetch(`http://127.0.0.1:${address.port}/api/v1/me/notifications/stream`, {
      headers: { authorization: ada.authorization },
      signal: controller.signal,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');

    await follow();
    await t.drainOutbox();
    const reader = res.body?.getReader();
    const decoder = new TextDecoder();
    let received = '';
    while (!received.includes('new_follower')) {
      const chunk = await reader?.read();
      if (!chunk || chunk.done) break;
      received += decoder.decode(chunk.value);
    }
    controller.abort();
    expect(received).toContain('event: notification');
    expect(received).toContain('"unread":1');
  });
});
