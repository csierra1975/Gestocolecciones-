import type { FastifyRequest } from 'fastify';
import type { SessionClient } from '../domain/refresh-session.js';

const MAX_USER_AGENT = 512;

/** Navegador e IP de la petición, para la lista de sesiones abiertas. */
export function sessionClientOf(request: FastifyRequest): SessionClient {
  const userAgent = request.headers['user-agent'];
  return {
    userAgent: typeof userAgent === 'string' ? userAgent.slice(0, MAX_USER_AGENT) : null,
    ip: request.ip || null,
  };
}
