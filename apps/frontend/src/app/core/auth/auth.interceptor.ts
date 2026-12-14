import { HttpErrorResponse, type HttpInterceptorFn, type HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { SessionRenewal } from './session-renewal';
import { SessionStore } from './session.store';

/**
 * Añade el token de acceso (en memoria) a las peticiones de la API. Ante un 401 renueva la
 * sesión con la cookie de refresco una sola vez, en cola con las demás peticiones, y repite
 * la petición; si vuelve a fallar, el error sigue su curso. Las rutas /auth/ no llevan
 * token ni se reintentan.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const apiBase = inject(API_BASE_URL);
  if (!req.url.startsWith(apiBase) || req.url.startsWith(`${apiBase}/auth/`)) {
    return next(req);
  }
  const session = inject(SessionStore);
  const renewal = inject(SessionRenewal);

  return next(withToken(req, session.accessToken())).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
        return throwError(() => error);
      }
      return renewal
        .renew()
        .pipe(
          switchMap((token) => (token ? next(withToken(req, token)) : throwError(() => error))),
        );
    }),
  );
};

function withToken<T>(req: HttpRequest<T>, token: string | null): HttpRequest<T> {
  return token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
}
