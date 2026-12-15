import {
  conversationPageSchema,
  messagePageSchema,
  messageSchema,
  startConversationResponseSchema,
} from '@gestocolecciones/contracts';
import { Profile } from '../src/modules/profiles/domain/profile.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Auth = { authorization: string };

describe('Mensajes privados (e2e)', () => {
  let t: TestApp;
  let ada: Auth;
  let bob: Auth;
  let cat: Auth;

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000001',
      email: 'ada@example.com',
    });
    bob = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000002',
      email: 'bob@example.com',
    });
    cat = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000003',
      email: 'cat@example.com',
    });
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
    // Los perfiles de las pruebas son recientes: se envejecen para no chocar con los límites de cuentas nuevas.
    for (const id of [
      '00000000-0000-7000-8000-000000000001',
      '00000000-0000-7000-8000-000000000002',
    ]) {
      const profile = await t.profiles.findByUserIds([id]);
      const found = profile[0];
      if (!found) throw new Error('falta el perfil');
      await t.profiles.save(
        Profile.restore({ ...found.toProps(), createdAt: new Date('2026-01-01T00:00:00.000Z') }),
      );
    }
  });

  afterEach(async () => {
    await t.close();
  });

  const open = (headers: Auth, handle: string, body: string) =>
    t.app.inject({
      method: 'POST',
      url: '/api/v1/me/conversations',
      headers,
      payload: { handle, body },
    });

  it('exige sesión', async () => {
    for (const [method, url] of [
      ['GET', '/api/v1/me/conversations'],
      ['POST', '/api/v1/me/conversations'],
      ['GET', `/api/v1/me/conversations/${'0'.repeat(8)}-0000-7000-8000-000000000001/messages`],
    ] as const) {
      expect((await t.app.inject({ method, url })).statusCode).toBe(401);
    }
  });

  it('abre una conversación, la ve la otra persona con lo sin leer y se responde', async () => {
    const started = await open(ada, 'bob', 'Hola <b>Bob</b>, mira https://ejemplo.es');
    expect(started.statusCode).toBe(201);
    const { conversation, message } = startConversationResponseSchema.parse(started.json());
    expect(message).toMatchObject({ mine: true, body: 'Hola Bob, mira https://ejemplo.es' });
    expect(conversation).toMatchObject({ with: { handle: 'bob' }, unread: false });

    const bobList = conversationPageSchema.parse(
      (await t.app.inject({ method: 'GET', url: '/api/v1/me/conversations', headers: bob })).json(),
    );
    expect(bobList.unread).toBe(1);
    expect(bobList.items[0]).toMatchObject({
      id: conversation.id,
      with: { handle: 'ada_retro' },
      unread: true,
      lastMessage: { mine: false },
    });

    t.clock.advance(1000);
    const read = await t.app.inject({
      method: 'POST',
      url: `/api/v1/me/conversations/${conversation.id}/read`,
      headers: bob,
    });
    expect(read.statusCode).toBe(204);
    const afterRead = conversationPageSchema.parse(
      (await t.app.inject({ method: 'GET', url: '/api/v1/me/conversations', headers: bob })).json(),
    );
    expect(afterRead.unread).toBe(0);

    t.clock.advance(1000);
    const reply = await t.app.inject({
      method: 'POST',
      url: `/api/v1/me/conversations/${conversation.id}/messages`,
      headers: bob,
      payload: { body: 'Hola Ada' },
    });
    expect(reply.statusCode).toBe(201);
    expect(messageSchema.parse(reply.json()).mine).toBe(true);

    const thread = messagePageSchema.parse(
      (
        await t.app.inject({
          method: 'GET',
          url: `/api/v1/me/conversations/${conversation.id}/messages?limit=1`,
          headers: ada,
        })
      ).json(),
    );
    expect(thread.items.map((m) => [m.body, m.mine])).toEqual([['Hola Ada', false]]);
    expect(thread.nextCursor).toBeTruthy();
    const older = messagePageSchema.parse(
      (
        await t.app.inject({
          method: 'GET',
          url: `/api/v1/me/conversations/${conversation.id}/messages?cursor=${thread.nextCursor ?? ''}`,
          headers: ada,
        })
      ).json(),
    );
    expect(older.items).toHaveLength(1);
    // Nunca se expone el id de la otra persona.
    expect(JSON.stringify(thread)).not.toContain('00000000-0000-7000-8000-00000000000');
  });

  it('una persona ajena no ve la conversación y los errores tienen su código', async () => {
    const { conversation } = startConversationResponseSchema.parse(
      (await open(ada, 'bob', 'secreto')).json(),
    );
    const url = `/api/v1/me/conversations/${conversation.id}`;
    expect(
      (await t.app.inject({ method: 'GET', url: `${url}/messages`, headers: cat })).statusCode,
    ).toBe(404);
    expect(
      (
        await t.app.inject({
          method: 'POST',
          url: `${url}/messages`,
          headers: cat,
          payload: { body: 'x' },
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (await t.app.inject({ method: 'POST', url: `${url}/read`, headers: cat })).statusCode,
    ).toBe(404);
    expect(
      (
        await t.app.inject({
          method: 'GET',
          url: '/api/v1/me/conversations/no-es-uuid/messages',
          headers: ada,
        })
      ).statusCode,
    ).toBe(404);
    expect((await open(cat, 'bob', 'hola')).statusCode).toBe(409); // cat no tiene perfil
    expect((await open(ada, 'nadie', 'hola')).statusCode).toBe(404);
    expect((await open(ada, 'ada_retro', 'hola')).statusCode).toBe(400);
    expect((await open(ada, 'bob', '   ')).statusCode).toBe(400);
    expect(
      (
        await t.app.inject({
          method: 'GET',
          url: '/api/v1/me/conversations?cursor=basura',
          headers: ada,
        })
      ).statusCode,
    ).toBe(400);
  });

  it('frena los mensajes con demasiados enlaces', async () => {
    expect((await open(ada, 'bob', 'https://a.es https://b.es https://c.es')).statusCode).toBe(400);
    expect((await open(ada, 'bob', 'Hola')).statusCode).toBe(201);
  });
});
