import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { CORRELATION_ID_HEADER } from '@gestocolecciones/contracts';

const SAFE_ID = /^[A-Za-z0-9._-]{1,128}$/;

/**
 * Devuelve el id de correlación de la petición: el que envía el cliente si es seguro,
 * o uno nuevo. Lo deja en la cabecera para que Fastify y el logger usen el mismo valor.
 */
export function resolveCorrelationId(req: IncomingMessage): string {
  const incoming = req.headers[CORRELATION_ID_HEADER];
  if (typeof incoming === 'string' && SAFE_ID.test(incoming)) {
    return incoming;
  }
  const generated = randomUUID();
  req.headers[CORRELATION_ID_HEADER] = generated;
  return generated;
}
