import { activityPageSchema, collectionSchema, itemSchema } from '@gestocolecciones/contracts';
import { PS2 } from '../src/modules/catalog/testing/platform.fixtures.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

describe('Portal y feed (e2e)', () => {
  let t: TestApp;
  let ada: Record<string, string>;
  let bob: Record<string, string>;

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
  });

  afterEach(async () => {
    await t.close();
  });

  async function collectionWithItems(headers: Record<string, string>, titles: string[]) {
    const created = await t.app.inject({
      method: 'POST',
      url: '/api/v1/collections',
      headers,
      payload: { typeId: 'videogames', name: 'Retro PAL' },
    });
    const id = collectionSchema.parse(created.json()).id;
    const items: string[] = [];
    for (const title of titles) {
      const res = await t.app.inject({
        method: 'POST',
        url: `/api/v1/collections/${id}/items`,
        headers,
        payload: {
          kind: 'game',
          title,
          purchasePrice: { amountMinor: 987654, currency: 'EUR' },
          attributes: { platform: PS2.id, format: 'physical' },
        },
      });
      items.push(itemSchema.parse(res.json()).id);
    }
    return { id, items };
  }

  const publish = (headers: Record<string, string>, id: string, visibility = 'public') =>
    t.app.inject({
      method: 'PATCH',
      url: `/api/v1/collections/${id}`,
      headers,
      payload: { visibility },
    });

  const portal = async (query = '') => {
    const res = await t.app.inject({ method: 'GET', url: `/api/v1/portal${query}` });
    expect(res.statusCode).toBe(200);
    expect(res.body).not.toContain('987654');
    expect(res.body).not.toContain('00000000-0000-7000-8000-00000000000');
    return { res, page: activityPageSchema.parse(res.json()) };
  };

  it('el portal enseña solo lo público, agrupado y sin datos privados', async () => {
    const { id } = await collectionWithItems(ada, ['Ico', 'Shadow of the Colossus']);
    // Privada: no sale nada aunque haya altas.
    expect((await portal()).page.items).toEqual([]);

    t.clock.advance(1000);
    await publish(ada, id);
    const { res, page } = await portal();
    expect(res.headers['cache-control']).toBe('public, max-age=60');
    expect(page.items.map((e) => [e.type, e.actor.handle, e.collection.name, e.itemCount])).toEqual(
      [
        ['collection_published', 'ada_retro', 'Retro PAL', 0],
        ['item_added', 'ada_retro', 'Retro PAL', 2],
      ],
    );
    expect(page.items[1]?.items.map((i) => i.title)).toEqual(['Ico', 'Shadow of the Colossus']);

    // Volver a privada la retira del portal al instante.
    await publish(ada, id, 'private');
    expect((await portal()).page.items).toEqual([]);
  });

  it('el feed enseña las novedades de quien sigues', async () => {
    const { id } = await collectionWithItems(ada, ['Ico']);
    await publish(ada, id);
    const empty = await t.app.inject({ method: 'GET', url: '/api/v1/me/feed', headers: bob });
    expect(activityPageSchema.parse(empty.json()).items).toEqual([]);

    await t.app.inject({ method: 'PUT', url: '/api/v1/profiles/ada_retro/follow', headers: bob });
    const feed = await t.app.inject({
      method: 'GET',
      url: '/api/v1/me/feed?limit=1',
      headers: bob,
    });
    const page = activityPageSchema.parse(feed.json());
    expect(page.items.map((e) => e.type)).toEqual(['collection_published']);
    expect(page.nextCursor).not.toBeNull();

    const next = await t.app.inject({
      method: 'GET',
      url: `/api/v1/me/feed?limit=1&cursor=${page.nextCursor ?? ''}`,
      headers: bob,
    });
    expect(activityPageSchema.parse(next.json()).items.map((e) => e.type)).toEqual(['item_added']);
    expect((await t.app.inject({ method: 'GET', url: '/api/v1/me/feed' })).statusCode).toBe(401);
  });

  it('valida la consulta', async () => {
    const bad = await t.app.inject({ method: 'GET', url: '/api/v1/portal?cursor=nope' });
    expect(bad.statusCode).toBe(400);
    const tooMany = await t.app.inject({ method: 'GET', url: '/api/v1/portal?limit=500' });
    expect(tooMany.statusCode).toBe(400);
  });
});
