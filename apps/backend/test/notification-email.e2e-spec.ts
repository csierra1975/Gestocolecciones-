import { notificationPreferencesSchema } from '@gestocolecciones/contracts';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Auth = { authorization: string };

const ADA = '00000000-0000-7000-8000-000000000001';
const BOB = '00000000-0000-7000-8000-000000000002';

describe('Avisos por correo (e2e)', () => {
  let t: TestApp;
  let ada: Auth;
  let bob: Auth;

  const api = (method: 'GET' | 'PUT', url: string, headers?: Auth, payload?: object) =>
    t.app.inject({
      method,
      url: `/api/v1${url}`,
      ...(headers ? { headers } : {}),
      ...(payload ? { payload } : {}),
    });
  const follow = () => api('PUT', '/profiles/ada_retro/follow', bob);
  const prefs = (emailNewFollower: boolean, emailNewComment = false) =>
    api('PUT', '/me/notification-preferences', ada, { emailNewFollower, emailNewComment });

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, { id: ADA, email: 'ada@example.com' });
    bob = await signInAs(t, { id: BOB, email: 'bob@example.com' });
    for (const [headers, handle] of [
      [ada, 'ada_retro'],
      [bob, 'bob'],
    ] as const) {
      await api('PUT', '/me/profile', headers, {
        handle,
        displayName: null,
        bio: null,
        country: null,
      });
    }
  });

  afterEach(async () => {
    await t.close();
  });

  it('exige sesión', async () => {
    expect((await api('GET', '/me/notification-preferences')).statusCode).toBe(401);
    expect((await api('PUT', '/me/notification-preferences')).statusCode).toBe(401);
  });

  it('por defecto no hay ningún correo activado', async () => {
    const res = await api('GET', '/me/notification-preferences', ada);
    expect(notificationPreferencesSchema.parse(res.json())).toEqual({
      emailNewFollower: false,
      emailNewComment: false,
    });
  });

  it('guarda las preferencias y rechaza cuerpos incompletos o con campos de más', async () => {
    expect((await prefs(true, false)).statusCode).toBe(200);
    expect(
      notificationPreferencesSchema.parse(
        (await api('GET', '/me/notification-preferences', ada)).json(),
      ),
    ).toEqual({ emailNewFollower: true, emailNewComment: false });
    expect(
      (await api('PUT', '/me/notification-preferences', ada, { emailNewFollower: true }))
        .statusCode,
    ).toBe(400);
    expect(
      (
        await api('PUT', '/me/notification-preferences', ada, {
          emailNewFollower: true,
          emailNewComment: true,
          extra: 1,
        })
      ).statusCode,
    ).toBe(400);
  });

  it('sin preferencias, el aviso llega a la app pero no por correo', async () => {
    await follow();
    await t.drainOutbox();
    expect(t.notificationMails.sent).toEqual([]);
  });

  it('con el correo activado, avisa por correo solo del tipo elegido', async () => {
    await prefs(true, false);
    await follow();
    await t.drainOutbox();
    expect(t.notificationMails.sent).toEqual([
      { userId: ADA, type: 'new_follower', actor: { handle: 'bob', displayName: null } },
    ]);
  });

  it('un fallo del correo no tumba el aviso de la app ni lo repite', async () => {
    await prefs(true, false);
    t.notificationMails.failing = true;
    await follow();
    const result = await t.drainOutbox();
    expect(result).toEqual({ delivered: 1, failed: 0 });
    expect(await t.drainOutbox()).toEqual({ delivered: 0, failed: 0 });
    const page = await api('GET', '/me/notifications', ada);
    expect(page.json<{ unread: number }>().unread).toBe(1);
  });
});
