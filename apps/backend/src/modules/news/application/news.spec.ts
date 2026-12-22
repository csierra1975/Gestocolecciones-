import { RecordingAdminAudit } from '../../../shared-kernel/testing/recording-admin-audit.js';
import { describe, expect, it } from 'vitest';
import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import { FeedError } from '../domain/feed-errors.js';
import { FakeFeedFetcher } from '../testing/fake-feed-fetcher.js';
import { InMemoryNewsRepository } from '../testing/in-memory-news-repository.js';
import {
  DeleteNewsSource,
  ListNews,
  ListNewsSources,
  MAX_NEWS_SOURCES,
  NEWS_RETENTION_DAYS,
  RefreshAllNewsSources,
  RefreshNewsSource,
  RegisterNewsSource,
} from './news-use-cases.js';

const NOW = new Date('2026-06-01T12:00:00.000Z');
const URL_A = 'https://example.com/a.xml';

const feed = (...titles: string[]) =>
  `<rss><channel>${titles
    .map(
      (t) =>
        `<item><title>${t}</title><link>https://example.com/${t}</link><pubDate>Mon, 01 Jun 2026 10:00:00 GMT</pubDate></item>`,
    )
    .join('')}</channel></rss>`;

function fixture() {
  const news = new InMemoryNewsRepository();
  const audit = new RecordingAdminAudit();
  const fetcher = new FakeFeedFetcher();
  const clock = new FixedClock(NOW);
  const ids = new SequentialIdGenerator('n');
  const refresh = new RefreshNewsSource(news, fetcher, ids, clock);
  return {
    news,
    audit,
    fetcher,
    clock,
    register: new RegisterNewsSource(news, ids, clock, audit),
    sources: new ListNewsSources(news),
    remove: new DeleteNewsSource(news, audit),
    refresh,
    refreshAll: new RefreshAllNewsSources(news, refresh, clock),
    list: new ListNews(news),
  };
}

async function registered(f: ReturnType<typeof fixture>, url = URL_A) {
  const result = await f.register.execute({ actorId: 'admin-1', name: 'Prensa', url });
  if (!result.ok) throw new Error('setup');
  return result.value;
}

describe('RegisterNewsSource', () => {
  it('registra y no permite repetir la URL', async () => {
    const f = fixture();
    await registered(f);
    const again = await f.register.execute({ actorId: 'admin-1', name: 'Otra', url: URL_A });
    expect(!again.ok && again.error.code).toBe('news_source_already_exists');
    expect(await f.sources.execute()).toHaveLength(1);
  });

  it('rechaza URL no seguras sin guardar nada', async () => {
    const f = fixture();
    const result = await f.register.execute({
      actorId: 'admin-1',
      name: 'X',
      url: 'http://10.0.0.1/rss',
    });
    expect(result.ok).toBe(false);
    expect(await f.sources.execute()).toHaveLength(0);
  });

  it('limita el número de fuentes', async () => {
    const f = fixture();
    for (let i = 0; i < MAX_NEWS_SOURCES; i += 1)
      await registered(f, `https://e${String(i)}.example.com/rss`);
    const result = await f.register.execute({
      actorId: 'admin-1',
      name: 'X',
      url: 'https://extra.example.com/rss',
    });
    expect(!result.ok && result.error.code).toBe('news_source_limit_reached');
  });
});

describe('RefreshNewsSource', () => {
  it('guarda lo nuevo, anota la descarga y no duplica en la siguiente', async () => {
    const f = fixture();
    const source = await registered(f);
    f.fetcher.serve(URL_A, feed('uno', 'dos'));
    const first = await f.refresh.execute({ sourceId: source.id });
    expect(first.ok && first.value.added).toBe(2);
    expect(first.ok && first.value.source.toProps()).toMatchObject({
      lastFetchedAt: NOW,
      lastError: null,
    });
    f.fetcher.serve(URL_A, feed('uno', 'dos', 'tres'));
    const second = await f.refresh.execute({ sourceId: source.id });
    expect(second.ok && second.value.added).toBe(1);
    expect((await f.list.execute({ limit: 10 })).items).toHaveLength(3);
  });

  it('anota el fallo con su código y no deja pasar nada', async () => {
    const f = fixture();
    const source = await registered(f);
    f.fetcher.serve(URL_A, new FeedError('feed_timeout'));
    const result = await f.refresh.execute({ sourceId: source.id });
    expect(result.ok && result.value.added).toBe(0);
    expect(result.ok && result.value.source.toProps()).toMatchObject({
      lastError: 'feed_timeout',
      consecutiveFailures: 1,
    });
  });

  it('un feed hostil cuenta como fallo y no guarda nada', async () => {
    const f = fixture();
    const source = await registered(f);
    f.fetcher.serve(URL_A, '<!DOCTYPE x [<!ENTITY a "b">]><rss><channel/></rss>');
    const result = await f.refresh.execute({ sourceId: source.id });
    expect(result.ok && result.value.source.toProps().lastError).toBe('feed_forbidden_dtd');
    expect((await f.list.execute({ limit: 10 })).items).toHaveLength(0);
  });

  it('una fuente inexistente da not found', async () => {
    const result = await fixture().refresh.execute({ sourceId: 'nope' });
    expect(!result.ok && result.error.code).toBe('news_source_not_found');
  });
});

describe('RefreshAllNewsSources', () => {
  it('refresca todas, salta las que fallan demasiado y poda lo antiguo', async () => {
    const f = fixture();
    const good = await registered(f);
    const broken = await registered(f, 'https://broken.example.com/rss');
    f.fetcher.serve(URL_A, feed('uno'));
    // La rota ya acumula fallos seguidos: la pasada automática no la toca.
    let failing = broken;
    for (let i = 0; i < 10; i += 1) failing = failing.failed('feed_timeout');
    await f.news.updateSource(failing);
    const old = new Date(NOW.getTime() - (NEWS_RETENTION_DAYS + 1) * 24 * 60 * 60 * 1000);
    await f.news.insertItems([
      {
        id: 'old',
        sourceId: good.id,
        guid: 'old',
        title: 'Vieja',
        summary: null,
        author: null,
        url: 'https://example.com/vieja',
        publishedAt: old,
        fetchedAt: old,
      },
    ]);
    expect(await f.refreshAll.execute()).toEqual({ refreshed: 1, added: 1 });
    expect(f.fetcher.requested).toEqual([URL_A]);
    expect((await f.list.execute({ limit: 10 })).items.map((i) => i.title)).toEqual(['uno']);
  });
});

describe('DeleteNewsSource y ListNews', () => {
  it('anota en el diario el alta y la baja de una fuente', async () => {
    const f = fixture();
    const source = await registered(f);
    await f.remove.execute({ actorId: 'admin-1', sourceId: source.id });

    expect(f.audit.entries.map((e) => [e.action, e.detail])).toEqual([
      ['news_source_added', URL_A],
      ['news_source_removed', URL_A],
    ]);
  });

  it('borra la fuente con sus noticias y filtra por fuente', async () => {
    const f = fixture();
    const a = await registered(f);
    const b = await registered(f, 'https://b.example.com/rss');
    f.fetcher.serve(URL_A, feed('uno'));
    f.fetcher.serve('https://b.example.com/rss', feed('dos'));
    await f.refreshAll.execute();
    expect((await f.list.execute({ sourceId: b.id, limit: 10 })).items.map((i) => i.title)).toEqual(
      ['dos'],
    );
    expect((await f.remove.execute({ actorId: 'admin-1', sourceId: a.id })).ok).toBe(true);
    expect((await f.list.execute({ limit: 10 })).items.map((i) => i.title)).toEqual(['dos']);
    const missing = await f.remove.execute({ actorId: 'admin-1', sourceId: a.id });
    expect(!missing.ok && missing.error.code).toBe('news_source_not_found');
  });
});
