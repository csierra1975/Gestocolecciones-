import { inject, Injectable } from '@angular/core';
import { catchError, of, tap, type Observable } from 'rxjs';
import type { SessionRefresher } from '../../core/auth/session-refresher';
import { SessionStore } from '../../core/auth/session.store';
import type { LoginRequest } from '../api/generated/models/login-request';
import type { LoginResponse } from '../api/generated/models/login-response';
import type { MfaLoginRequest } from '../api/generated/models/mfa-login-request';
import type { SessionResponse } from '../api/generated/models/session-response';
import { AuthService } from '../api/generated/services/auth.service';

/** Reto del segundo paso: la contraseña era correcta pero falta el código (ADR 063). */
export type MfaChallenge = Exclude<LoginResponse, SessionResponse>;

export const isMfaChallenge = (response: LoginResponse): response is MfaChallenge =>
  'mfaRequired' in response;

/**
 * Abre, renueva y cierra la sesión con el cliente generado. Implementa el puerto
 * `SessionRefresher` de core para que el interceptor pueda renovar sin depender de data-access.
 */
@Injectable({ providedIn: 'root' })
export class AuthSessionService implements SessionRefresher {
  private readonly api = inject(AuthService);
  private readonly session = inject(SessionStore);

  /** Con verificación en dos pasos no hay sesión todavía: devuelve el reto. */
  logIn(credentials: LoginRequest): Observable<LoginResponse> {
    return this.api.login({ body: credentials }).pipe(
      tap((response) => {
        if (!isMfaChallenge(response)) {
          this.session.start(response);
        }
      }),
    );
  }

  /** Canjea el ticket de la vuelta del login social; con 2FA activa devuelve el reto. */
  completeOAuth(ticket: string): Observable<LoginResponse> {
    return this.api.completeOAuthLogin({ body: { ticket } }).pipe(
      tap((response) => {
        if (!isMfaChallenge(response)) {
          this.session.start(response);
        }
      }),
    );
  }

  completeMfa(body: MfaLoginRequest): Observable<SessionResponse> {
    return this.api.loginMfa({ body }).pipe(tap((response) => this.session.start(response)));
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
