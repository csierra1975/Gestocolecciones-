import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FeedError } from '../domain/feed-errors.js';
import { HttpsFeedFetcher } from './https-feed-fetcher.js';

type Handler = (req: http.IncomingMessage, res: http.ServerResponse) => void;

let server: http.Server;
let handler: Handler;
let base: string;

beforeEach(async () => {
  server = http.createServer((req, res) => handler(req, res));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

// Servidor local sin TLS: se inyecta el transporte HTTP y se permite la IP de bucle.
const local = (overrides: { timeoutMs?: number; maxBytes?: number } = {}) =>
  new HttpsFeedFetcher({
    timeoutMs: overrides.timeoutMs ?? 2_000,
    maxBytes: overrides.maxBytes ?? 1_000,
    transport: http,
    isBlocked: () => false,
  });

const xml = (res: http.ServerResponse, body: string, type = 'application/rss+xml') => {
  res.writeHead(200, { 'content-type': type });
  res.end(body);
};

const failure = async (promise: Promise<unknown>) => {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(FeedError);
  return (error as FeedError).code;
};

describe('HttpsFeedFetcher', () => {
  it('descarga el cuerpo y pide el feed sin comprimir', async () => {
    let accept = '';
    handler = (req, res) => {
      accept = String(req.headers['accept-encoding']);
      xml(res, '<rss/>');
    };
    await expect(local().fetch(`${base}/feed`)).resolves.toBe('<rss/>');
    expect(accept).toBe('identity');
  });

  it('no sigue redirecciones', async () => {
    handler = (_req, res) => {
      res.writeHead(302, { location: 'https://example.com/otro' });
      res.end();
    };
    expect(await failure(local().fetch(`${base}/feed`))).toBe('feed_redirect_not_followed');
  });

  it('rechaza estados distintos de 200', async () => {
    handler = (_req, res) => {
      res.writeHead(500);
      res.end('error');
    };
    expect(await failure(local().fetch(`${base}/feed`))).toBe('feed_http_status');
  });

  it('rechaza un tipo de contenido que no es XML', async () => {
    handler = (_req, res) => xml(res, '<rss/>', 'text/html');
    expect(await failure(local().fetch(`${base}/feed`))).toBe('feed_content_type');
  });

  const gzipped = (res: http.ServerResponse, body: string) => {
    res.writeHead(200, { 'content-type': 'application/xml', 'content-encoding': 'gzip' });
    res.end(gzipSync(body));
  };

  it('descomprime gzip aunque se haya pedido sin comprimir', async () => {
    handler = (_req, res) => gzipped(res, '<rss/>');
    await expect(local().fetch(`${base}/feed`)).resolves.toBe('<rss/>');
  });

  it('corta un gzip que al descomprimirse supera el máximo', async () => {
    handler = (_req, res) => gzipped(res, 'x'.repeat(100_000));
    expect(await failure(local().fetch(`${base}/feed`))).toBe('feed_too_large');
  });

  it.each([
    ['en la cabecera', 'text/xml; charset=ISO-8859-1', '<rss>información</rss>'],
    ['en el XML', 'text/xml', '<?xml version="1.0" encoding="iso-8859-1"?><rss>información</rss>'],
  ])('respeta la codificación declarada %s', async (_where, type, body) => {
    handler = (_req, res) => {
      res.writeHead(200, { 'content-type': type });
      res.end(Buffer.from(body, 'latin1'));
    };
    await expect(local().fetch(`${base}/feed`)).resolves.toBe(body);
  });

  it('rechaza otra compresión o un gzip roto', async () => {
    handler = (_req, res) => {
      res.writeHead(200, { 'content-type': 'application/xml', 'content-encoding': 'br' });
      res.end('zz');
    };
    expect(await failure(local().fetch(`${base}/feed`))).toBe('feed_content_encoding');
  });

  it('rechaza un cuerpo que dice ser gzip y no lo es', async () => {
    handler = (_req, res) => {
      res.writeHead(200, { 'content-type': 'application/xml', 'content-encoding': 'gzip' });
      res.end('zz');
    };
    expect(await failure(local().fetch(`${base}/feed`))).toBe('feed_content_encoding');
  });

  it('rechaza por la cabecera content-length si ya supera el máximo', async () => {
    handler = (_req, res) => xml(res, 'x'.repeat(2_000));
    expect(await failure(local().fetch(`${base}/feed`))).toBe('feed_too_large');
  });

  it('corta un cuerpo sin longitud declarada en cuanto supera el máximo', async () => {
    handler = (_req, res) => {
      res.writeHead(200, { 'content-type': 'application/xml' });
      const timer = setInterval(() => res.write('x'.repeat(400)), 5);
      res.on('close', () => clearInterval(timer));
    };
    expect(await failure(local().fetch(`${base}/feed`))).toBe('feed_too_large');
  });

  it('corta si el servidor tarda más del tiempo total', async () => {
    handler = (_req, res) => {
      res.writeHead(200, { 'content-type': 'application/xml' });
      res.write('<rss>');
      // Goteo lento: nunca termina.
      const timer = setInterval(() => res.write(' '), 20);
      res.on('close', () => clearInterval(timer));
    };
    expect(await failure(local({ timeoutMs: 150 }).fetch(`${base}/feed`))).toBe('feed_timeout');
  });

  it('informa de un fallo de red', async () => {
    const closed = base;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    expect(await failure(local().fetch(`${closed}/feed`))).toBe('feed_network_error');
    // Deja el servidor "abierto" para el afterEach.
    server = http.createServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  });
});

describe('HttpsFeedFetcher con la configuración real', () => {
  const real = new HttpsFeedFetcher({ timeoutMs: 1_000, maxBytes: 1_000 });

  it.each([
    'http://example.com/feed',
    'https://127.0.0.1/feed',
    'https://localhost/feed',
    'https://user:pw@example.com/feed',
    'https://example.com:8080/feed',
  ])('no llega a conectar con %s', async (url) => {
    expect(await failure(real.fetch(url))).toBe('feed_url_not_allowed');
  });

  it('bloquea un nombre que resuelve a una dirección privada (comprobación al conectar)', async () => {
    handler = (_req, res) => xml(res, '<rss/>');
    const port = new URL(base).port;
    // `localhost` resuelve a bucle local: con la regla real de direcciones no se conecta.
    const guarded = new HttpsFeedFetcher({ timeoutMs: 1_000, maxBytes: 1_000, transport: http });
    expect(await failure(guarded.fetch(`http://localhost:${port}/feed`))).toBe(
      'feed_address_blocked',
    );
  });
});
