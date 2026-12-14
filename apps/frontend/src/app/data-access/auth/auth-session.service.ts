import { inject, Injectable } from '@angular/core';
import { catchError, of, tap, type Observable } from 'rxjs';
import type { SessionRefresher } from '../../core/auth/session-refresher';
import { SessionStore } from '../../core/auth/session.store';
import type { LoginRequest } from '../api/generated/models/login-request';
import type { SessionResponse } from '../api/generated/models/session-response';
import { AuthService } from '../api/generated/services/auth.service';

/**
 * Abre, renueva y cierra la sesión con el cliente generado. Implementa el puerto
 * `SessionRefresher` de core para que el interceptor pueda renovar sin depender de data-access.
 */
@Injectable({ providedIn: 'root' })
export class AuthSessionService implements SessionRefresher {
  private readonly api = inject(AuthService);
  private readonly session = inject(SessionStore);

  logIn(credentials: LoginRequest): Observable<SessionResponse> {
    return this.api
      .login({ body: credentials })
      .pipe(tap((response) => this.session.start(response)));
  }

  refresh(): Observable<SessionResponse> {
    return this.api.refreshSession();
  }

  /** Cierra la sesión en local aunque el servidor no responda: el usuario quiere salir. */
  logOut(): Observable<unknown> {
    return this.api.logout().pipe(
      catchError(() => of(null)),
      tap(() => this.session.clear()),
    );
  }
}
