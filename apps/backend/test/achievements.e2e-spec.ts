import {
  collectionSchema,
  myAchievementListSchema,
  myAchievementSchema,
  notificationPageSchema,
  problemDetailsSchema,
  publicAchievementListSchema,
} from '@gestocolecciones/contracts';
import { PS2 } from '../src/modules/catalog/testing/platform.fixtures.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Auth = { authorization: string };

const ADA_ID = '00000000-0000-7000-8000-000000000001';
const BOB_ID = '00000000-0000-7000-8000-000000000002';

describe('Logros e insignias (e2e)', () => {
  let t: TestApp;
  let ada: Auth;
  let bob: Auth;

  const api = (method: 'GET' | 'POST' | 'PUT', url: string, headers?: Auth, payload?: object) =>
    t.app.inject({
      method,
      url: `/api/v1${url}`,
      ...(headers ? { headers } : {}),
      ...(payload ? { payload } : {}),
    });

  const addGame = async (headers: Auth) => {
    const collection = collectionSchema.parse(
      (await api('POST', '/collections', headers, { typeId: 'videogames', name: 'Retro' })).json(),
    );
    const res = await api('POST', `/collections/${collection.id}/items`, headers, {
      kind: 'game',
      title: 'Ico',
      attributes: { platform: PS2.id, format: 'physical' },
    });
    expect(res.statusCode).toBe(201);
  };

  const mine = async (headers: Auth) =>
    myAchievementListSchema.parse((await api('GET', '/me/achievements', headers)).json()).items;

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, { id: ADA_ID, email: 'ada@example.com' });
    bob = await signInAs(t, { id: BOB_ID, email: 'bob@example.com' });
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

  it('catalogar el primer ítem concede el logro, avisa y se ve en el perfil público', async () => {
    expect((await mine(ada)).every((a) => a.earnedAt === null)).toBe(true);
    await addGame(ada);

    const list = await mine(ada);
    expect(list.map((a) => a.code)).toEqual([
      'first_item',
      'catalog_100',
      'set_completed',
      'first_trade',
      'trader_10',
      'critic_50',
      'challenge_winner',
    ]);
    expect(list[0]).toMatchObject({ code: 'first_item', hidden: false });
    expect(list[0]?.earnedAt).not.toBeNull();

    await t.drainOutbox();
    const notifications = notificationPageSchema.parse(
      (await api('GET', '/me/notifications', ada)).json(),
    );
    expect(notifications.items[0]).toMatchObject({
      type: 'achievement_unlocked',
      achievement: 'first_item',
    });

    // Público y sin sesión: solo los conseguidos, sin ids de la cuenta.
    const shown = await api('GET', '/profiles/ada_retro/achievements');
    expect(shown.statusCode).toBe(200);
    expect(publicAchievementListSchema.parse(shown.json()).items.map((a) => a.code)).toEqual([
      'first_item',
    ]);
    expect(shown.body).not.toContain(ADA_ID);
    expect((await api('GET', '/profiles/nadie/achievements')).statusCode).toBe(404);
  });

  it('se puede ocultar un logro del perfil y volver a enseñarlo', async () => {
    await addGame(ada);
    const hidden = await api('PUT', '/me/achievements/first_item', ada, { hidden: true });
    expect(hidden.statusCode).toBe(200);
    expect(myAchievementSchema.parse(hidden.json())).toMatchObject({ hidden: true });
    expect(
      publicAchievementListSchema.parse(
        (await api('GET', '/profiles/ada_retro/achievements')).json(),
      ).items,
    ).toEqual([]);
    await api('PUT', '/me/achievements/first_item', ada, { hidden: false });
    expect(
      publicAchievementListSchema.parse(
        (await api('GET', '/profiles/ada_retro/achievements')).json(),
      ).items,
    ).toHaveLength(1);
  });

  it('cada persona solo toca sus logros: lo no conseguido o desconocido es 404', async () => {
    await addGame(ada);
    // Bob no tiene ese logro: no puede ocultar el de Ada.
    const foreign = await api('PUT', '/me/achievements/first_item', bob, { hidden: true });
    expect(foreign.statusCode).toBe(404);
    expect(problemDetailsSchema.parse(foreign.json()).code).toBe('achievement_not_found');
    expect((await mine(ada))[0]?.hidden).toBe(false);
    expect((await mine(bob)).every((a) => a.earnedAt === null)).toBe(true);

    expect((await api('PUT', '/me/achievements/inventado', ada, { hidden: true })).statusCode).toBe(
      404,
    );
    expect(
      (await api('PUT', '/me/achievements/first_item', ada, { hidden: 'si' })).statusCode,
    ).toBe(400);
    expect(
      (await api('PUT', '/me/achievements/first_item', ada, { hidden: true, extra: 1 })).statusCode,
    ).toBe(400);
  });
});
