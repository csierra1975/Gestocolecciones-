import { describe, expect, it } from 'vitest';
import { MAX_AUTOMATIC_FAILURES, NewsSource } from './news-source.js';

const NOW = new Date('2026-06-01T10:00:00.000Z');
const register = (name: string, url: string) =>
  NewsSource.register({ id: 'source-1', name, url, now: NOW });

describe('NewsSource', () => {
  it('registra una fuente con el nombre en texto plano', () => {
    const result = register('  <b>3DJuegos</b>  ', 'https://example.com/rss');
    expect(result.ok && result.value.toProps()).toEqual({
      id: 'source-1',
      name: '3DJuegos',
      url: 'https://example.com/rss',
      lastFetchedAt: null,
      lastError: null,
      consecutiveFailures: 0,
      createdAt: NOW,
    });
  });

  it('señala nombre y URL inválidos a la vez', () => {
    const result = register('   ', 'http://localhost/x');
    expect(!result.ok && result.error.issues).toEqual([
      { path: 'name', code: 'invalid_name' },
      { path: 'url', code: 'url_not_https' },
    ]);
  });

  it('rechaza nombres demasiado largos', () => {
    expect(register('n'.repeat(81), 'https://example.com/rss').ok).toBe(false);
  });

  it('cuenta los fallos seguidos, los pone a cero al acertar y deja de reintentar solo', () => {
    const created = register('Prensa', 'https://example.com/rss');
    if (!created.ok) throw new Error('setup');
    let source = created.value;
    for (let i = 0; i < MAX_AUTOMATIC_FAILURES; i += 1) {
      expect(source.shouldAutoRefresh).toBe(true);
      source = source.failed('feed_timeout');
    }
    expect(source.shouldAutoRefresh).toBe(false);
    expect(source.toProps().lastError).toBe('feed_timeout');
    const recovered = source.succeeded(NOW);
    expect(recovered.shouldAutoRefresh).toBe(true);
    expect(recovered.toProps()).toMatchObject({ lastError: null, lastFetchedAt: NOW });
  });
});
