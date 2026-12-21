import '@fastify/cookie';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { CookieSettings } from './session-cookies.js';

export const OAUTH_BINDING_COOKIE = 'oauth_binding';
/** Solo viaja a la vuelta del proveedor. */
export const OAUTH_BINDING_COOKIE_PATH = '/api/v1/auth/oauth';
const MAX_AGE_SECONDS = 10 * 60;

/**
 * Ata el flujo OAuth al navegador que lo empezó. `SameSite=Lax` porque la vuelta es una
 * navegación desde el dominio del proveedor (con `Strict` no llegaría).
 */
export function setOAuthBindingCookie(
  reply: FastifyReply,
  value: string,
  settings: CookieSettings,
): void {
  void reply.setCookie(OAUTH_BINDING_COOKIE, value, {
    httpOnly: true,
    secure: settings.secure,
    sameSite: 'lax',
    path: OAUTH_BINDING_COOKIE_PATH,
    maxAge: MAX_AGE_SECONDS,
  });
}

export function takeOAuthBindingCookie(
  request: FastifyRequest,
  reply: FastifyReply,
  settings: CookieSettings,
): string | undefined {
  const value = request.cookies[OAUTH_BINDING_COOKIE];
  void reply.clearCookie(OAUTH_BINDING_COOKIE, {
    httpOnly: true,
    secure: settings.secure,
    sameSite: 'lax',
    path: OAUTH_BINDING_COOKIE_PATH,
  });
  return value;
}
