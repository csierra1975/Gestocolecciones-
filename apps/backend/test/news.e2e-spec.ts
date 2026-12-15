import {
  newsPageSchema,
  newsSourceListSchema,
  newsSourceSchema,
  problemDetailsSchema,
  refreshNewsSourceResponseSchema,
} from '@gestocolecciones/contracts';
import { FeedError } from '../src/modules/news/domain/feed-errors.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Auth = { authorization: string };

const FEED_URL = 'https://feed.example.com/rss.xml';
const feed = (...titles: string[]) =>
  `<rss><channel>${titles
    .map(
      (t) =>
        `<item><title>${t}</title><link>https://example.com/${t}</link><description>&lt;p&gt;Resumen de ${t}&lt;/p&gt;&lt;script&gt;x()&lt;/script&gt;</description><pubDate>Mon, 01 Jun 2026 10:00:00 GMT</pubDate></item>`,
    )
    .join('')}</channel></rss>`;

describe('Agregador de noticias (e2e)', () => {
  let t: TestApp;
  let admin: Auth;
  let user: Auth;

  const api = (method: 'GET' | 'POST' | 'DELETE', url: string, headers?: Auth, payload?: object) =>
    t.app.inject({
      method,
      url: `/api/v1${url}`,
      ...(headers ? { headers } : {}),
      ...(payload ? { payload } : {}),
    });

  const addSource = async (url = FEED_URL, name = 'Prensa retro') => {
    const res = await api('POST', '/admin/news/sources', admin, { name, url });
    expect(res.statusCode).toBe(201);
    return newsSourceSchema.parse(res.json());
  };

  beforeEach(async () => {
    t = await createTestApp();
    admin = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000001',
      email: 'admin@example.com',
      role: 'admin',
    });
    user = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000002',
      email: 'user@example.com',
    });
  });

  afterEach(() => t.app.close());

  it('solo el administrador gestiona las fuentes', async () => {
    for (const [method, url] of [
      ['GET', '/admin/news/sources'],
      ['POST', '/admin/news/sources'],
      ['POST', '/admin/news/sources/00000000-0000-7000-8000-0000000000aa/refresh'],
      ['DELETE', '/admin/news/sources/00000000-0000-7000-8000-0000000000aa'],
    ] as const) {
      expect((await api(method, url)).statusCode).toBe(401);
      expect(
        (await api(method, url, user, method === 'POST' ? { name: 'x', url: FEED_URL } : undefined))
          .statusCode,
      ).toBe(403);
    }
  });

  it('registra una fuente, la lista y rechaza repetirla', async () => {
    const source = await addSource();
    expect(source).toMatchObject({ url: FEED_URL, lastFetchedAt: null, consecutiveFailures: 0 });
    const list = newsSourceListSchema.parse(
      (await api('GET', '/admin/news/sources', admin)).json(),
    );
    expect(list.items.map((s) => s.id)).toEqual([source.id]);
    const again = await api('POST', '/admin/news/sources', admin, { name: 'Otra', url: FEED_URL });
    expect(again.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(again.json()).code).toBe('news_source_already_exists');
  });

  it.each([
    'http://feed.example.com/rss',
    'https://127.0.0.1/rss',
    'https://169.254.169.254/latest/meta-data',
    'https://localhost/rss',
    'https://user:pw@feed.example.com/rss',
    'https://feed.example.com:8443/rss',
  ])('rechaza la URL insegura %s', async (url) => {
    const res = await api('POST', '/admin/news/sources', admin, { name: 'Mala', url });
    expect(res.statusCode).toBe(400);
  });

  it('descarga la fuente, publica las noticias en texto plano y no duplica', async () => {
    const source = await addSource();
    t.feeds.serve(FEED_URL, feed('zelda', 'mario'));
    const refreshed = refreshNewsSourceResponseSchema.parse(
      (await api('POST', `/admin/news/sources/${source.id}/refresh`, admin)).json(),
    );
    expect(refreshed.added).toBe(2);
    expect(refreshed.source.lastFetchedAt).not.toBeNull();

    const page = newsPageSchema.parse((await api('GET', '/news')).json());
    expect(page.items).toHaveLength(2);
    expect(page.items.find((i) => i.title === 'zelda')).toMatchObject({
      summary: 'Resumen de zelda',
      source: { id: source.id, name: 'Prensa retro' },
    });
    expect(JSON.stringify(page)).not.toContain('<');

    const again = refreshNewsSourceResponseSchema.parse(
      (await api('POST', `/admin/news/sources/${source.id}/refresh`, admin)).json(),
    );
    expect(again.added).toBe(0);
  });

  it('pagina y filtra por fuente', async () => {
    const a = await addSource();
    const b = await addSource('https://b.example.com/rss', 'Otra');
    t.feeds.serve(FEED_URL, feed('uno', 'dos', 'tres'));
    t.feeds.serve('https://b.example.com/rss', feed('cuatro'));
    await api('POST', `/admin/news/sources/${a.id}/refresh`, admin);
    await api('POST', `/admin/news/sources/${b.id}/refresh`, admin);

    const first = newsPageSchema.parse((await api('GET', '/news?limit=3')).json());
    expect(first.items).toHaveLength(3);
    expect(first.nextCursor).not.toBeNull();
    const second = newsPageSchema.parse(
      (await api('GET', `/news?limit=3&cursor=${first.nextCursor ?? ''}`)).json(),
    );
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();

    const onlyB = newsPageSchema.parse((await api('GET', `/news?sourceId=${b.id}`)).json());
    expect(onlyB.items.map((i) => i.title)).toEqual(['cuatro']);
    expect((await api('GET', '/news?cursor=basura')).statusCode).toBe(400);
  });

  it('un fallo de descarga se anota en la fuente y no rompe la petición', async () => {
    const source = await addSource();
    t.feeds.serve(FEED_URL, new FeedError('feed_too_large'));
    const res = await api('POST', `/admin/news/sources/${source.id}/refresh`, admin);
    expect(res.statusCode).toBe(200);
    const body = refreshNewsSourceResponseSchema.parse(res.json());
    expect(body).toMatchObject({
      added: 0,
      source: { lastError: 'feed_too_large', consecutiveFailures: 1 },
    });
  });

  it('borrar la fuente retira sus noticias', async () => {
    const source = await addSource();
    t.feeds.serve(FEED_URL, feed('uno'));
    await api('POST', `/admin/news/sources/${source.id}/refresh`, admin);
    expect((await api('DELETE', `/admin/news/sources/${source.id}`, admin)).statusCode).toBe(204);
    expect(newsPageSchema.parse((await api('GET', '/news')).json()).items).toEqual([]);
    expect((await api('DELETE', `/admin/news/sources/${source.id}`, admin)).statusCode).toBe(404);
    expect((await api('POST', `/admin/news/sources/${source.id}/refresh`, admin)).statusCode).toBe(
      404,
    );
  });
});
