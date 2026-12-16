import { collectionSchema, itemSchema } from '@gestocolecciones/contracts';
import { PS2 } from '../src/modules/catalog/testing/platform.fixtures.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Auth = { authorization: string };

const ADA_ID = '00000000-0000-7000-8000-000000000001';
const BASE = 'http://localhost:4200';

describe('Compartir en redes (e2e)', () => {
  let t: TestApp;
  let ada: Auth;
  let collectionId: string;
  let itemId: string;

  const api = (method: 'GET' | 'POST' | 'PATCH' | 'PUT', url: string, payload?: object) =>
    t.app.inject({
      method,
      url: `/api/v1${url}`,
      ...(method === 'GET' ? {} : { headers: ada }),
      ...(payload ? { payload } : {}),
    });

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, { id: ADA_ID, email: 'ada@example.com' });
    await api('PUT', '/me/profile', {
      handle: 'ada_retro',
      displayName: 'Ada',
      bio: null,
      country: null,
    });
    collectionId = collectionSchema.parse(
      (
        await api('POST', '/collections', {
          typeId: 'videogames',
          name: 'Retro <de> Ada',
          description: 'Clásicos & rarezas',
        })
      ).json(),
    ).id;
    itemId = itemSchema.parse(
      (
        await api('POST', `/collections/${collectionId}/items`, {
          kind: 'game',
          title: 'Ico',
          attributes: { platform: PS2.id, format: 'physical' },
        })
      ).json(),
    ).id;
  });

  afterEach(async () => {
    await t.close();
  });

  const publish = (visibility: string) =>
    api('PATCH', `/collections/${collectionId}`, { visibility });

  it('lo privado no tiene página ni tarjeta', async () => {
    for (const url of [
      `/share/c/${collectionId}`,
      `/share/c/${collectionId}/card.png`,
      `/share/c/${collectionId}/i/${itemId}`,
      `/share/c/${collectionId}/i/${itemId}/card.png`,
    ]) {
      expect((await api('GET', url)).statusCode).toBe(404);
    }
    expect(t.shareCards.rendered).toEqual([]);
  });

  it('una colección pública tiene página con Open Graph que lleva a la web', async () => {
    await publish('public');
    const res = await api('GET', `/share/c/${collectionId}?lang=en`);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(res.headers['cache-control']).toBe('public, max-age=300');
    expect(res.body).toContain('<html lang="en">');
    expect(res.body).toContain('<meta property="og:title" content="Retro &lt;de&gt; Ada">');
    expect(res.body).toContain('content="Clásicos &amp; rarezas"');
    expect(res.body).toContain(
      `<meta property="og:image" content="${BASE}/s/c/${collectionId}/card.png?lang=en">`,
    );
    expect(res.body).toContain(`url=${BASE}/c/${collectionId}"`);
    expect(res.body).not.toContain('noindex');
  });

  it('dibuja la tarjeta de la colección con su autor y sus ítems', async () => {
    await publish('public');
    const res = await api('GET', `/share/c/${collectionId}/card.png`);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('image/png');
    expect(res.rawPayload.subarray(1, 4).toString()).toBe('PNG');
    expect(t.shareCards.rendered).toEqual([
      {
        lang: 'es',
        card: expect.objectContaining({
          kind: 'collection',
          title: 'Retro <de> Ada',
          owner: 'Ada',
          itemCount: 1,
        }) as unknown,
      },
    ]);
  });

  it('un ítem compartido por enlace tiene página sin indexar y tarjeta', async () => {
    await publish('unlisted');
    const page = await api('GET', `/share/c/${collectionId}/i/${itemId}`);
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain('<meta name="robots" content="noindex">');
    expect(page.body).toContain(`url=${BASE}/c/${collectionId}/items/${itemId}"`);
    const card = await api('GET', `/share/c/${collectionId}/i/${itemId}/card.png`);
    expect(card.statusCode).toBe(200);
    expect(t.shareCards.rendered[0]?.card).toMatchObject({
      kind: 'item',
      title: 'Ico',
      subtitle: 'Retro <de> Ada',
      itemCount: null,
    });
  });

  it('rechaza un idioma desconocido', async () => {
    await publish('public');
    expect((await api('GET', `/share/c/${collectionId}?lang=fr`)).statusCode).toBe(400);
  });
});
