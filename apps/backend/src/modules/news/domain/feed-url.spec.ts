import { describe, expect, it } from 'vitest';
import { parseFeedUrl, safeLink } from './feed-url.js';

describe('parseFeedUrl', () => {
  it('acepta una URL https con nombre de host y quita el fragmento', () => {
    const result = parseFeedUrl(' https://example.com/feed.xml#x ');
    expect(result.ok && result.value.toString()).toBe('https://example.com/feed.xml');
  });

  it('acepta el puerto 443 explícito', () => {
    expect(parseFeedUrl('https://example.com:443/rss').ok).toBe(true);
  });

  it.each([
    ['http://example.com/feed', 'url_not_https'],
    ['ftp://example.com/feed', 'url_not_https'],
    ['https://user:pass@example.com/feed', 'url_has_credentials'],
    ['https://example.com:8443/feed', 'url_port_not_allowed'],
    ['https://127.0.0.1/feed', 'url_host_is_ip'],
    ['https://[::1]/feed', 'url_host_is_ip'],
    ['https://169.254.169.254/latest', 'url_host_is_ip'],
    ['https://localhost/feed', 'url_host_not_public'],
    ['https://intranet/feed', 'url_host_not_public'],
    ['https://printer.local/feed', 'url_host_not_public'],
    ['https://db.internal/feed', 'url_host_not_public'],
    ['esto no es una url', 'invalid_url'],
    ['', 'invalid_url'],
    [`https://example.com/${'a'.repeat(500)}`, 'invalid_url'],
  ])('rechaza %s', (raw, code) => {
    const result = parseFeedUrl(raw);
    expect(!result.ok && result.error).toBe(code);
  });
});

describe('safeLink', () => {
  it('deja pasar http y https', () => {
    expect(safeLink('https://example.com/a')).toBe('https://example.com/a');
    expect(safeLink('http://example.com/a')).toBe('http://example.com/a');
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,hola',
    'https://u:p@example.com/',
    '',
    '  ',
    'x',
  ])('descarta %s', (raw) => {
    expect(safeLink(raw)).toBeNull();
  });

  it('descarta null y undefined', () => {
    expect(safeLink(null)).toBeNull();
    expect(safeLink(undefined)).toBeNull();
  });
});
