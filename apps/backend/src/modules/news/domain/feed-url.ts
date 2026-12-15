import { isIP } from 'node:net';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';

export const FEED_URL_MAX_LENGTH = 500;

/**
 * URL de una fuente: solo `https`, puerto 443, sin credenciales ni fragmento, con nombre de host
 * (nunca una IP literal ni `localhost`). La comprobación de las IP a las que resuelve el nombre
 * se hace al conectar (ADR 047): esta es solo la primera barrera.
 */
export function parseFeedUrl(raw: string): Result<URL, string> {
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > FEED_URL_MAX_LENGTH) return err('invalid_url');
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return err('invalid_url');
  }
  if (url.protocol !== 'https:') return err('url_not_https');
  if (url.username !== '' || url.password !== '') return err('url_has_credentials');
  if (url.port !== '' && url.port !== '443') return err('url_port_not_allowed');
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (isIP(host) !== 0) return err('url_host_is_ip');
  if (!host.includes('.') || host === 'localhost' || host.endsWith('.localhost')) {
    return err('url_host_not_public');
  }
  if (host.endsWith('.local') || host.endsWith('.internal')) return err('url_host_not_public');
  url.hash = '';
  return ok(url);
}

/** Enlace de una noticia: solo `http` o `https`, sin credenciales. */
export function safeLink(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > 2000) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username !== '' || url.password !== '') return null;
    return url.toString();
  } catch {
    return null;
  }
}
