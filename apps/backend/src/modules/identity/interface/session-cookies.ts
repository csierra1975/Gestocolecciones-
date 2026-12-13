import { randomBytes, timingSafeEqual } from 'node:crypto';
import '@fastify/cookie';
import { XSRF_COOKIE, XSRF_HEADER } from '@gestocolecciones/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ForbiddenError } from '../../../shared-kernel/domain/domain-error.js';
import { DomainException } from '../../../shared-kernel/interface/http/domain-exception.js';

export const REFRESH_COOKIE = 'refresh_token';
/** El refresh token solo viaja a las rutas de autenticación. */
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

export interface CookieSettings {
  readonly secure: boolean;
}

/**
 * Refresh token en cookie HttpOnly + SameSite=Strict, y token anti-CSRF de doble envío en
 * una cookie legible por el frontend (Angular la copia en la cabecera X-XSRF-TOKEN).
 */
export function setSessionCookies(
  reply: FastifyReply,
  refreshToken: string,
  expiresAt: Date,
  settings: CookieSettings,
): void {
  void reply.setCookie(REFRESH_COOKIE, refreshToken, {
    httpOnly: true,
    secure: settings.secure,
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
    expires: expiresAt,
  });
  void reply.setCookie(XSRF_COOKIE, randomBytes(32).toString('base64url'), {
    httpOnly: false,
    secure: settings.secure,
    sameSite: 'strict',
    path: '/',
    expires: expiresAt,
  });
  void reply.header('cache-control', 'no-store');
}

export function clearSessionCookies(reply: FastifyReply, settings: CookieSettings): void {
  void reply.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: settings.secure,
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
  });
  void reply.clearCookie(XSRF_COOKIE, { secure: settings.secure, sameSite: 'strict', path: '/' });
}

export function readRefreshCookie(request: FastifyRequest): string | undefined {
  return request.cookies[REFRESH_COOKIE];
}

/** Doble envío: la cabecera debe coincidir con la cookie (comparación en tiempo constante). */
export function assertCsrf(request: FastifyRequest): void {
  const cookie = request.cookies[XSRF_COOKIE];
  const header = request.headers[XSRF_HEADER.toLowerCase()];
  if (typeof cookie !== 'string' || typeof header !== 'string' || !safeEqual(cookie, header)) {
    throw new DomainException(new ForbiddenError('csrf_token_invalid'));
  }
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length > 0 && left.length === right.length && timingSafeEqual(left, right);
}
