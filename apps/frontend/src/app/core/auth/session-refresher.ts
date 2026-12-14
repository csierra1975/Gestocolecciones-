import { InjectionToken } from '@angular/core';
import { XSRF_COOKIE, type SessionResponse } from '@gestocolecciones/contracts';
import type { Observable } from 'rxjs';

/**
 * Renueva la sesión con la cookie de refresco. `core` define el puerto y `data-access` lo
 * implementa con el cliente generado (core no puede depender de data-access).
 */
export interface SessionRefresher {
  refresh(): Observable<SessionResponse>;
}

export const SESSION_REFRESHER = new InjectionToken<SessionRefresher>('SessionRefresher');

/**
 * La cookie anti-CSRF (legible desde JS a propósito) la fija el backend junto a la de refresco
 * (HttpOnly). Si no está, no hay sesión que restaurar y nos ahorramos una petición que daría 401.
 */
export function hasSessionCookie(cookies: string = document.cookie): boolean {
  return cookies.split(';').some((cookie) => cookie.trim().startsWith(`${XSRF_COOKIE}=`));
}
