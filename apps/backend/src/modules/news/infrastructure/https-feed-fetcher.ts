import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import type { LookupFunction } from 'node:net';
import { gunzipSync } from 'node:zlib';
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
 * redirecciones, tiempo total máximo y tamaño máximo (se corta en cuanto se supera). Se pide
 * sin comprimir; si aun así llega en gzip, se descomprime con el mismo tope de tamaño (ADR 089).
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
            try {
              const body = decodeBody(response, Buffer.concat(chunks), maxBytes);
              finish(() => resolve(body));
            } catch (error) {
              fail(codeOf(error));
            }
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
  if (encoding && encoding !== 'identity' && encoding !== 'gzip') return 'feed_content_encoding';
  const declared = Number(response.headers['content-length']);
  if (Number.isFinite(declared) && declared > maxBytes) return 'feed_too_large';
  return null;
}

/** Descomprime (si hace falta) sin pasar del tope y lee el texto con su codificación. */
function decodeBody(response: http.IncomingMessage, raw: Buffer, maxBytes: number): string {
  let body = raw;
  if (response.headers['content-encoding'] === 'gzip') {
    try {
      body = gunzipSync(raw, { maxOutputLength: maxBytes });
    } catch (error) {
      const tooLarge = (error as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE';
      throw new FeedError(tooLarge ? 'feed_too_large' : 'feed_content_encoding');
    }
  }
  const declared =
    /charset="?([\w-]+)/i.exec(response.headers['content-type'] ?? '')?.[1] ??
    /^<\?xml[^>]*encoding=["']([\w-]+)/.exec(body.subarray(0, 200).toString('latin1'))?.[1];
  try {
    return new TextDecoder(declared ?? 'utf-8').decode(body);
  } catch {
    // Codificación desconocida: se prueba como UTF-8.
    return new TextDecoder().decode(body);
  }
}

const codeOf = (error: unknown): string => {
  if (error instanceof FeedError) return error.code;
  if (error instanceof Error && error.cause instanceof FeedError) return error.cause.code;
  return 'feed_network_error';
};
