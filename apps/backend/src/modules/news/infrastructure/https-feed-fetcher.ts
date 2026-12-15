import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import type { LookupFunction } from 'node:net';
import type { FeedFetcher } from '../application/ports/feed-fetcher.js';
import { FeedError } from '../domain/feed-errors.js';
import { parseFeedUrl } from '../domain/feed-url.js';
import { isBlockedAddress } from '../domain/ip-guard.js';

export interface HttpsFeedFetcherOptions {
  readonly timeoutMs: number;
  readonly maxBytes: number;
  /** Solo para tests: otro transporte (HTTP local) y otra regla de direcciones. */
  readonly transport?: typeof https | typeof http;
  readonly isBlocked?: (address: string) => boolean;
}

/**
 * Descarga un feed con las defensas de ADR 047: solo HTTPS al puerto 443, comprobación de las
 * IP a las que resuelve el nombre en el momento de conectar (evita SSRF y rebinding), sin
 * redirecciones, tiempo total máximo, tamaño máximo (se corta en cuanto se supera) y cuerpo
 * sin comprimir para no exponerse a bombas de descompresión.
 */
export class HttpsFeedFetcher implements FeedFetcher {
  constructor(private readonly options: HttpsFeedFetcherOptions) {}

  fetch(rawUrl: string): Promise<string> {
    const { timeoutMs, maxBytes, transport = https, isBlocked = isBlockedAddress } = this.options;
    if (!this.options.transport && !parseFeedUrl(rawUrl).ok) {
      return Promise.reject(new FeedError('feed_url_not_allowed'));
    }
    const lookup: LookupFunction = (hostname, lookupOptions, callback) => {
      dns.lookup(hostname, { ...lookupOptions, all: true }, (error, addresses) => {
        if (error) {
          callback(error, '', 4);
          return;
        }
        const allowed = addresses.filter((a) => !isBlocked(a.address));
        // Basta una dirección prohibida para rechazar el nombre entero.
        const [first] = allowed;
        if (!first || allowed.length !== addresses.length) {
          callback(new FeedError('feed_address_blocked'), '', 4);
        } else if (lookupOptions.all) {
          callback(null, allowed);
        } else {
          callback(null, first.address, first.family);
        }
      });
    };

    return new Promise<string>((resolve, reject) => {
      let settled = false;
      const finish = (action: () => void): void => {
        if (settled) return;
        settled = true;
        clearTimeout(deadline);
        action();
      };
      const fail = (code: string): void => {
        finish(() => {
          request.destroy();
          reject(new FeedError(code));
        });
      };

      const request = transport.request(
        rawUrl,
        {
          method: 'GET',
          lookup,
          agent: false,
          headers: {
            accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
            'accept-encoding': 'identity',
            'user-agent': 'Gestocolecciones-NewsFetcher/1.0',
          },
        },
        (response) => {
          const rejection = rejectionOf(response, maxBytes);
          if (rejection) {
            fail(rejection);
            return;
          }
          const chunks: Buffer[] = [];
          let size = 0;
          response.on('data', (chunk: Buffer) => {
            size += chunk.length;
            if (size > maxBytes) {
              fail('feed_too_large');
              return;
            }
            chunks.push(chunk);
          });
          response.on('end', () => {
            finish(() => resolve(Buffer.concat(chunks).toString('utf8')));
          });
          response.on('error', () => {
            fail('feed_network_error');
          });
        },
      );
      const deadline = setTimeout(() => {
        fail('feed_timeout');
      }, timeoutMs);
      request.on('error', (error) => {
        fail(codeOf(error));
      });
      request.end();
    });
  }
}

/** Código de rechazo según las cabeceras de la respuesta, o null si se puede leer el cuerpo. */
function rejectionOf(response: http.IncomingMessage, maxBytes: number): string | null {
  const status = response.statusCode ?? 0;
  if (status >= 300 && status < 400) return 'feed_redirect_not_followed';
  if (status !== 200) return 'feed_http_status';
  const type = response.headers['content-type'] ?? '';
  if (!/xml/i.test(type)) return 'feed_content_type';
  const encoding = response.headers['content-encoding'];
  if (encoding && encoding !== 'identity') return 'feed_content_encoding';
  const declared = Number(response.headers['content-length']);
  if (Number.isFinite(declared) && declared > maxBytes) return 'feed_too_large';
  return null;
}

const codeOf = (error: unknown): string => {
  if (error instanceof FeedError) return error.code;
  if (error instanceof Error && error.cause instanceof FeedError) return error.cause.code;
  return 'feed_network_error';
};
